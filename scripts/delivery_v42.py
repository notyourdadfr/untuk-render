#!/usr/bin/env python3
"""V4.2 read-only GitHub artifact retrieval; explicit attachment claim/ack protocol."""
import argparse
import contextlib
import fcntl
import hashlib
import json
import os
import pathlib
import re
import stat
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

MAX_ARCHIVE = 200 * 1024 * 1024
MAX_VIDEO = 150 * 1024 * 1024
MAX_REPORT = 1024 * 1024
REPO = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
HEX = re.compile(r"^[0-9a-f]{64}$")
IDENT = re.compile(r"^[A-Za-z0-9_-]{1,128}$")


def sha(b):
    return hashlib.sha256(b).hexdigest()


def file_sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp = pathlib.Path(f.name)
        try:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)


def write_json(path, value):
    atomic(path, (json.dumps(value, indent=2, sort_keys=True) + "\n").encode())


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        old, new = urllib.parse.urlsplit(req.full_url), urllib.parse.urlsplit(newurl)
        if new.scheme != "https" or new.username or new.password:
            raise ValueError("Rejected unsafe artifact redirect")
        host = new.hostname or ""
        if not (host == "api.github.com" or host.endswith(".githubusercontent.com")
                or host.endswith(".blob.core.windows.net") or host.endswith(".oaiusercontent.com")):
            raise ValueError("Unexpected artifact download host")
        out = super().redirect_request(req, fp, code, msg, headers, newurl)
        if old.hostname != new.hostname:
            for key in ("Authorization", "Cookie", "X-GitHub-Api-Version"):
                out.remove_header(key)
        return out


class GitHub:
    def __init__(self, repo, token):
        if not REPO.fullmatch(repo):
            raise ValueError("Invalid repository")
        if not token:
            raise ValueError("Set authorized GH_TOKEN or GITHUB_TOKEN (Actions read). Never paste token into chat.")
        self.base = "https://api.github.com/repos/" + repo
        self.token = token
        self.opener = urllib.request.build_opener(SafeRedirect())

    def get(self, suffix, max_bytes=MAX_REPORT):
        req = urllib.request.Request(self.base + suffix, headers={
            "Accept": "application/vnd.github+json",
            "Authorization": "Bearer " + self.token,
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "Render-Studio-Artifact-Delivery/4.1",
        })
        try:
            with self.opener.open(req, timeout=45) as r:
                data = r.read(max_bytes + 1)
            if len(data) > max_bytes:
                raise ValueError("Response exceeds download limit")
            return data
        except urllib.error.HTTPError as e:
            raise RuntimeError(f"GitHub HTTP {e.code}; check Actions read access, expiry and rate limit") from None
        except urllib.error.URLError:
            raise RuntimeError("GitHub connection failed") from None

    def obj(self, suffix):
        return json.loads(self.get(suffix))

    def wait(self, run_id, seconds, interval):
        deadline = time.monotonic() + seconds
        while True:
            run = self.obj(f"/actions/runs/{run_id}")
            if run.get("id") != run_id:
                raise ValueError("Unexpected workflow run")
            if run.get("status") == "completed":
                if run.get("conclusion") != "success":
                    raise ValueError("Render run did not succeed: " + str(run.get("conclusion")))
                return run
            if time.monotonic() >= deadline:
                raise TimeoutError("Wait budget exhausted; resume with same run ID")
            print("Waiting for render workflow: " + str(run.get("status")), file=sys.stderr)
            time.sleep(min(interval, max(0, deadline-time.monotonic())))

    def artifact(self, run_id):
        data = self.obj(f"/actions/runs/{run_id}/artifacts?per_page=100")
        if data.get("total_count", 0)>100:
            raise ValueError("Too many artifacts; refusing ambiguous selection")
        for name in (f"render-production-{run_id}", f"render-v4-{run_id}"):
            matches = [a for a in data["artifacts"] if a["name"] == name and not a.get("expired")]
            if len(matches)>1:
                raise ValueError("Multiple matching artifacts")
            if matches:
                a=matches[0]
                if a.get("workflow_run",{}).get("id",run_id)!=run_id:
                    raise ValueError("Artifact not associated with requested run")
                if not 0 < a["size_in_bytes"] <= MAX_ARCHIVE:
                    raise ValueError("Artifact size exceeds cap")
                b=self.get(f"/actions/artifacts/{int(a['id'])}/zip",MAX_ARCHIVE)
                digest=a.get("digest")
                if digest is not None and digest!="sha256:"+sha(b):
                    raise ValueError("GitHub artifact ZIP hash mismatch")
                return a,b
        raise ValueError("No unexpired verified video artifact for requested run")


def bounded_read(z, name, size):
    info = z.getinfo(name)
    if info.file_size > size or info.is_dir():
        raise ValueError("Invalid artifact member size")
    kind = stat.S_IFMT(info.external_attr >> 16)
    if kind not in (0, stat.S_IFREG):
        raise ValueError("Non-regular artifact member")
    with z.open(info) as f:
        data=f.read(size+1)
    if len(data)!=info.file_size or len(data)>size:
        raise ValueError("Invalid artifact member payload")
    return data


def verified_videos(blob):
    import io
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        infos=z.infolist()
        names=[i.filename for i in infos]
        if len(names)>100 or len(names)!=len(set(names)):
            raise ValueError("Invalid artifact archive member count or duplicates")
        for i in infos:
            p=pathlib.PurePosixPath(i.filename)
            if p.is_absolute() or ".." in p.parts or "\\" in i.filename or re.match(r"^[A-Za-z]:",i.filename):
                raise ValueError("Unsafe ZIP path")
            if stat.S_IFMT(i.external_attr>>16)==stat.S_IFLNK:
                raise ValueError("ZIP symlinks not allowed")
        videos=[]
        for n in sorted(names):
            p=pathlib.PurePosixPath(n)
            if p.name!="final.mp4":
                continue
            parent=p.parent
            g=json.loads(bounded_read(z,str(parent/"guardian.json"),MAX_REPORT))
            m=json.loads(bounded_read(z,str(parent/"manifest.json"),MAX_REPORT))
            b=bounded_read(z,n,MAX_VIDEO)
            if g.get("status")!="passed" or not HEX.fullmatch(str(g.get("sha256",""))) or sha(b)!=g["sha256"] or g.get("bytes")!=len(b):
                raise ValueError("Guardian status or MP4 checksum/size mismatch")
            if (not g.get("job") or g["job"]!=m.get("job") or g["frames"]!=m.get("count")
                or g["fps"]!=m.get("fps") or g["resolution"]!=[m.get("width"),m.get("height")]):
                raise ValueError("Guardian/manifest identity or settings mismatch")
            if len(b)<12 or b[4:8]!=b"ftyp":
                raise ValueError("Not an MP4 container")
            videos.append((n,b,g))
        if not videos:
            raise ValueError("No verified MP4 inside ZIP")
        return videos


@contextlib.contextmanager
def ledger(root):
    root.mkdir(parents=True,exist_ok=True)
    with (root/".delivery.lock").open("a") as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        state=root/"ledger.json"
        rows=json.loads(state.read_text()) if state.exists() else {}
        yield rows
        write_json(state,rows)


def store(root, repo, run_id, artifact, videos, destination):
    result=[]
    with ledger(root) as state:
        for name,b,g in videos:
            key=sha(json.dumps([repo,run_id,destination,name,g["sha256"]],separators=(",",":")).encode())
            target=root/"files"/(key+".mp4")
            if target.exists() and file_sha(target)!=g["sha256"]:
                raise ValueError("Existing output file hash mismatch")
            if not target.exists():
                atomic(target,b)
            if key not in state:
                state[key]={"id":key,"status":"ready","repo":repo,"run_id":run_id,
                            "artifact_id":artifact["id"],"destination":destination,
                            "member":name,"path":str(target.resolve()),"sha256":g["sha256"],
                            "frames":g["frames"],"resolution":g["resolution"],"fps":g["fps"],
                            "bytes":len(b),"receipt":None}
            result.append(state[key].copy())
    return result


def transition(root, key, action, receipt=None):
    with ledger(root) as state:
        if key not in state:
            raise ValueError("Unknown delivery ID")
        row=state[key]
        if action=="claim":
            if row["status"]!="ready":
                raise ValueError("Not ready: "+row["status"]+"; never resend blindly")
            p=pathlib.Path(row["path"])
            if not p.is_file() or file_sha(p)!=row["sha256"]:
                raise ValueError("Attachment integrity failure")
            row["status"]="sending"
        elif action=="ack":
            if row["status"]=="delivered" and row["receipt"]==receipt:
                return row.copy()
            if row["status"]!="sending" or not receipt or len(receipt)>512:
                raise ValueError("Acknowledgement requires sending state and confirmed attachment receipt")
            row["status"]="delivered"
            row["receipt"]=receipt
        elif action=="release":
            if row["status"]!="sending":
                raise ValueError("Only sending item can be released after confirming non-delivery")
            row["status"]="ready"
        return row.copy()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root",default="delivery-out")
    sub=parser.add_subparsers(dest="action",required=True)
    w=sub.add_parser("wait")
    w.add_argument("--repo",default="notyourdadfr/untuk-render")
    w.add_argument("--run-id",type=int,required=True)
    w.add_argument("--destination",required=True,help="stable chat/recipient ID, not a token")
    w.add_argument("--wait-seconds",type=int,default=900)
    w.add_argument("--poll-seconds",type=int,default=15)
    for action in ("claim","ack","release"):
        p=sub.add_parser(action)
        p.add_argument("--id",required=True)
        if action=="ack":
            p.add_argument("--receipt",required=True)
        if action=="release":
            p.add_argument("--confirmed-not-sent",action="store_true",required=True)
    sub.add_parser("status")
    a=parser.parse_args()
    root=pathlib.Path(a.root).resolve()
    if a.action=="wait":
        if not IDENT.fullmatch(a.destination) or a.run_id<1 or not 0<=a.wait_seconds<=10800 or not 5<=a.poll_seconds<=120:
            raise ValueError("Invalid delivery parameters")
        gh=GitHub(a.repo,os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN"))
        run=gh.wait(a.run_id,a.wait_seconds,a.poll_seconds)
        artifact,blob=gh.artifact(a.run_id)
        result={"status":"verified","run_id":a.run_id,"run_url":run.get("html_url"),
                "items":store(root,a.repo,a.run_id,artifact,verified_videos(blob),a.destination)}
    elif a.action=="status":
        with ledger(root) as state:
            result={"items":list(state.values())}
    else:
        result=transition(root,a.id,a.action,getattr(a,"receipt",None))
    print(json.dumps(result,indent=2))


if __name__=="__main__":
    try:
        main()
    except Exception as e:
        print(f"Delivery failed: {type(e).__name__}: {e}",file=sys.stderr)
        sys.exit(1)
