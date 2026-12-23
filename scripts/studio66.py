"""Studio V6.6. Control is read only from the checked-out commit."""
import os, sys, json, time, threading, shutil, subprocess, hashlib, re
from pathlib import Path as P
from datetime import datetime, timezone
import queue_v42 as q

E = os.environ
run = E.get("GITHUB_RUN_ID","local")
repo = E.get("GITHUB_REPOSITORY","")
api = "repos/"+repo
result = P("result")
labels = "hero face hand subtitle lighting closing".split()
presets = {"Draft 720":("720x1280","5M",0.15),
           "Final 1080":("1080x1920","12M",0.25),
           "Hero Product 1080 HD":("1080x1920","20M",0.4)}

def cmd(*args):
    return subprocess.check_output(list(map(str,args)),text=True,timeout=600)

def gh(path,*args):
    return json.loads(cmd("gh","api",api+path,*args))

def select(control):
    pending = [x for x in control["queue"] if x["state"]=="ready"]
    def rank(x):
        d = datetime.fromisoformat(x["deadline"])
        if d.tzinfo is None:
            raise ValueError("Include timezone")
        return (not x.get("urgent",False),d,x["id"])
    return min(pending,key=rank) if pending else None

def layout(x):
    if bool(x.get("audio")) == (x.get("silent") is True):
        raise ValueError("Provide either audio or explicit silent mode")
    res,rate,sharp = presets[x["preset"]]
    req = q.validate(dict(id=x["id"],scene=x["scene"],duration=x["duration"],
        resolution=res,fps=24,fx="advanced",profile="original",camera="scene",
        strict=True,calibration_start=0,calibration_duration=.5,
        max_chunk_seconds=q.SIZES[res],budget_seconds=9000,max_retries=1))
    n = req["frames"]
    keys = [x["keys"][k] for k in labels]
    if len(set(keys))!=6 or any(type(i)!=int or not 0<=i<n for i in keys):
        raise ValueError("Six distinct zero-based frames required")
    if x["mode"]=="preview":
        return req,[(min(i,n-12),12,i-min(i,n-12)) for i in keys]
    # Target six seconds of work per runner, respecting actual V4 limits.
    import math
    minimum = math.ceil(n/req["max_frames"])
    preferred = min(8, max(1, math.ceil(n/144)))
    count = x.get("shards",max(minimum,preferred))
    if x["mode"]!="full" or type(count)!=int or not 1<=count<=24:
        raise ValueError("Expected full and 1–24 shards")
    parts = [(i*n//count,(i+1)*n//count-i*n//count,None) for i in range(count)]
    if any(not 12<=size<=req["max_frames"] for _,size,_ in parts):
        raise ValueError("Adjust shards to respect engine limits")
    return req,parts

def signature(x):
    tree = cmd("git","ls-tree","-r","HEAD","--",".",":(exclude)lab66/control.json")
    return hashlib.sha256((tree+json.dumps({k:x[k] for k in
        ["id","scene","duration","keys","preset"]},sort_keys=True)).encode()).hexdigest()

def plan(control,x):
    matrix,mode,issue = [],"idle",""
    if x:
        req,parts = layout(x)
        mode = x["mode"]
        matrix = list(range(len(parts)))
        if mode=="full":
            prior = int(x["approved_run"])
            info = gh(f"/actions/runs/{prior}")
            if info["conclusion"]!="success" or info["head_branch"]!=E["GITHUB_REF_NAME"]:
                raise ValueError("Preview not approved on this branch")
            names = gh(f"/actions/runs/{prior}/artifacts")["artifacts"]
            if not any(a["name"]==f"preview-{prior}" and not a["expired"] for a in names):
                raise ValueError("Missing preview")
            if x["approved_digest"]!=signature(x):
                raise ValueError("Scene or settings changed")
            import tempfile
            with tempfile.TemporaryDirectory() as tmp:
                cmd("gh","run","download",prior,"-R",repo,"-n",f"preview-{prior}","-D",tmp)
                if q.read(P(tmp)/"review.json")["digest"]!=signature(x):
                    raise ValueError("Wrong preview")
        url = f"https://github.com/{repo}/actions/runs/{run}"
        board = "\n".join(f"- {j['id']} | {j['state']} | {j['deadline']}" for j in control["queue"])
        try:
            issue = gh("/issues","-f",f"title=Studio {x['id']} {mode} #{run}",
                       "-f",f"body=[Live run]({url})\n\n{board}")["number"]
        except Exception as exc:
            print("::warning::Dashboard unavailable, see job logs",exc)
    with open(E["GITHUB_OUTPUT"],"a") as f:
        print(f"matrix={json.dumps(matrix)}\nmode={mode}\nissue={issue}",file=f)

def monitor(folder,n,stop,status,parts):
    start = time.monotonic()
    comment = None
    issue = E.get("ISSUE")
    while True:
        end = stop.wait(12)
        done = min(n,len(list(folder.glob("f??????.png"))))
        seconds = time.monotonic()-start
        speed = 60*done/max(seconds,.01)
        eta = f"{60*(n-done)/speed:.0f}s" if speed else "pending"
        events = folder/"events.ndjson"
        error = ""
        if events.exists():
            for line in reversed(events.read_text().splitlines()):
                if '"error"' in line:
                    try:
                        error = json.loads(line).get("error","")[:180]
                        break
                    except ValueError:
                        pass
        msg = f"Run {run} · shard {folder.name} · {status[0]} · {done}/{n} ({done/n:.1%}) · {speed:.1f} fpm · ETA {eta} · plan {sum(p[1] for p in parts)}/{len(parts)} · last error {error or '-'}"
        print(msg,flush=True)
        if issue:
            try:
                path = f"/issues/comments/{comment}" if comment else f"/issues/{issue}/comments"
                comment = gh(path,"-X","PATCH" if comment else "POST","-f","body="+msg)["id"]
            except Exception:
                print("::warning::Progress comment failed")
                issue = None
        if end:
            return

def render(req,parts):
    i = int(E["PART"])
    start,n,key = parts[i]
    folder = P("work")/str(i)
    folder.mkdir(parents=True,exist_ok=True)
    stop,status = threading.Event(),["running"]
    t = threading.Thread(target=monitor,args=(folder,n,stop,status,parts))
    t.start()
    try:
        budget = q.Budget(1950)
        for attempt in range(2):
            try:
                q.render(req,start,n,folder,budget,{"events":[]},str(i),0)
                break
            except Exception as exc:
                if attempt:
                    raise
                print("::warning::Retrying verified frames",exc)
                status[0]="retry"
        dest = P("output")
        dest.mkdir(exist_ok=True)
        if key is not None:
            shutil.copy(folder/f"f{key:06}.png",dest/(labels[i]+".png"))
        else:
            for name in ["manifest.json","guardian.json","final.mp4"]:
                shutil.copy(folder/name,dest/name)
        q.save(dest/"range.json",[start,n,key])
        status[0]="passed"
    except Exception as exc:
        status[0]="failed "+str(exc)[:150]
        raise
    finally:
        stop.set()
        t.join()

def ff(*args):
    cmd("ffmpeg","-nostdin","-v","error","-y",*args)

def scan(video):
    p = subprocess.run(["ffmpeg","-nostdin","-v","info","-xerror","-i",str(video),
        "-vf","blackframe=amount=98:threshold=28,cropdetect=limit=24:round=2:reset=1:skip=0",
        "-f","null","-"],capture_output=True,text=True,check=True,timeout=600)
    crops = re.findall(r"crop=(\d+):(\d+):(\d+):(\d+)",p.stderr)
    return "pblack:" not in p.stderr,crops

def package(x,req,parts,checks):
    result.mkdir(exist_ok=True)
    paths = [P("pieces")/f"part-{i}" for i in range(len(parts))]
    for path,part in zip(paths,parts):
        if q.read(path/"range.json")!=list(part):
            raise ValueError("Shard order or range mismatch")
    w,h = map(int,req["resolution"].split("x"))
    if x["mode"]=="preview":
        for i,label in enumerate(labels):
            pic = result/(label+".png")
            shutil.copy(paths[i]/pic.name,pic)
            checks[label] = scan(pic)[0]
        for i,k in enumerate(labels):
            shutil.copy(result/(k+".png"),f"key{i}.png")
        ff("-i","key%d.png","-vf","scale=360:640,tile=3x2","-frames:v","1",result/"sheet.jpg")
        if all(checks.values()):
            q.save(result/"review.json",dict(run=run,digest=signature(x),keys=x["keys"]))
        return
    n = req["frames"]
    for p,(start,size,_) in zip(paths,parts):
        m = q.read(p/"manifest.json")
        if abs(m["start"]*24-start)>.001 or m["scene"]!=req["scene"]:
            raise ValueError("Wrong shard source")
    q.assemble(req,[(p,a[1]) for p,a in zip(paths,parts)],result,q.Budget(500),signature(x))
    checks["master_integrity"]=True
    master = result/"master.mp4"
    (result/"final.mp4").rename(master)
    upload = result/"upload.mp4"
    _,rate,sharp = presets[x["preset"]]
    audio = []
    if x.get("audio"):
        src = P(x["audio"]).resolve()
        if not src.is_relative_to(P("assets").resolve()) or not src.is_file():
            raise ValueError("Expected existing audio under assets/")
        audio = ["-i",src,"-map","0:v","-map","1:a:0","-af","loudnorm=I=-14:TP=-1.5:LRA=11",
                 "-c:a","aac","-b:a","192k","-ar","48000","-t",str(n/24)]
    ff("-i",master,*audio,"-vf",f"unsharp=5:5:{sharp}:5:5:0","-c:v","libx264",
       "-b:v",rate,"-maxrate",rate,"-bufsize",str(int(rate[:-1])*2)+"M",
       "-pix_fmt","yuv420p","-movflags","+faststart",upload)
    v = json.loads(cmd("ffprobe","-v","error","-count_frames","-show_streams",
                       "-show_format","-of","json",upload))
    stream = v["streams"][0]
    checks.update(resolution=[stream["width"],stream["height"]]==[w,h],
                  duration=abs(float(v["format"]["duration"])-n/24)<.065,
                  frames=int(stream["nb_read_frames"])==n,fps=stream["r_frame_rate"]=="24/1")
    checks["black"],crops = scan(upload)
    checks["decode"]=True
    checks["inset"]=bool(crops) and sum(int(a)<.90*w and int(b)<.90*h for a,b,_,_ in crops)<.2*n
    boxes = x.get("subtitle_boxes")
    checks["subtitle_safe"]=isinstance(boxes,list) and all(
        .05<=l<r<=.95 and .08<=t<b<=.85 for l,t,r,b in boxes)
    if audio:
        log = subprocess.run(["ffmpeg","-i",str(upload),"-vn","-af",
            "loudnorm=print_format=json","-f","null","-"],capture_output=True,text=True,check=True).stderr
        stats = json.loads(log[log.rfind("{"):log.rfind("}")+1])
        q.save(result/"audio.json",stats)
        checks["peak"]=float(stats["input_tp"])<=-1
        checks["loudness"]=abs(float(stats["input_i"])+14)<=1
        checks["audio_duration"]=abs(float(v["streams"][1]["duration"])-n/24)<.1
    else:
        checks["peak"]=checks["loudness"]="N/A (silent)" if x.get("silent") is True else False
    ff("-i",master,"-vf",rf"select=eq(n\,{x['keys']['hero']})","-frames:v","1",result/"cover.png")
    ff("-i",master,"-vf",rf"select=not(mod(n\,{(n+11)//12})),scale=270:480,tile=4x3",
       "-frames:v","1",result/"contact.jpg")
    checks["images"]=all((result/k).stat().st_size>0 for k in ["cover.png","contact.jpg"])
    for k in ["caption","pin"]:
        (result/(k+".txt")).write_text(x.get(k,""))
        checks[k]=bool(x.get(k,"").strip())

def main():
    control = q.read("lab66/control.json")
    x = select(control)
    op = sys.argv[1]
    if x and (x["scene"]!="bench66" or x["duration"]!=15):
        raise ValueError("This sandbox requires the instrumented 15 second scene")
    if op=="probe":
        if x:
            req,_ = layout(x)
            subprocess.run(["node","scripts/pose66.mjs",str(req["frames"])],check=True,timeout=240)
        return
    if op=="plan":
        return plan(control,x)
    req,parts = layout(x)
    if op=="render":
        return render(req,parts)
    checks = {}
    try:
        package(x,req,parts,checks)
        if False in checks.values():
            raise ValueError("QC failed: "+str(checks))
    except Exception as exc:
        checks["failure"]=str(exc)
        if (result/"upload.mp4").exists():
            (result/"upload.mp4").rename(result/"FAILED-review-only.mp4")
        raise
    finally:
        q.save(result/"qc.json",checks)
        print(checks)
        if "failure" not in checks:
            shutil.make_archive("studio66","zip",result)

if __name__=="__main__":
    main()
