import io
import json
import pathlib
import tempfile
import unittest
import urllib.request
import zipfile
from unittest.mock import patch
import sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"scripts"))
import delivery_v42 as d

def archive(b=None, guardian=None, manifest=None, extra=None):
    b=b or b'\0\0\0\x18ftypisomfixture'
    g={"status":"passed","job":"job","sha256":d.sha(b),"bytes":len(b),"frames":6,"fps":6,"resolution":[360,640]}
    m={"job":"job","count":6,"fps":6,"width":360,"height":640}
    if guardian:g.update(guardian)
    if manifest:m.update(manifest)
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,"w") as z:
        z.writestr("final.mp4",b);z.writestr("guardian.json",json.dumps(g));z.writestr("manifest.json",json.dumps(m))
        if extra:z.writestr(*extra)
    return buf.getvalue()

class DeliveryTests(unittest.TestCase):
    def test_mp4_and_hash(self):
        self.assertEqual(len(d.verified_videos(archive())),1)
        for b in (archive(guardian={"sha256":"0"*64}),archive(guardian={"status":"failed"}),archive(manifest={"job":"other"}),archive(manifest={"count":8}),archive(b=b"not a video at all")):
            with self.assertRaises(ValueError):d.verified_videos(b)

    def test_zip_traversal(self):
        with self.assertRaises(ValueError):d.verified_videos(archive(extra=("../oops","bad")))

    def test_no_double_send_and_idempotent_ack(self):
        with tempfile.TemporaryDirectory() as v:
            root=pathlib.Path(v); vids=d.verified_videos(archive()); args=(root,"owner/repo",17,{"id":5},vids,"roy")
            item=d.store(*args)[0]; k=item["id"]
            self.assertEqual(d.store(*args)[0]["id"],k)
            self.assertEqual(d.transition(root,k,"claim")["status"],"sending")
            with self.assertRaises(ValueError):d.transition(root,k,"claim")
            self.assertEqual(d.transition(root,k,"ack","confirmed-attachment-1")["status"],"delivered")
            self.assertEqual(d.transition(root,k,"ack","confirmed-attachment-1")["status"],"delivered")
            self.assertEqual(d.store(*args)[0]["status"],"delivered")
            with self.assertRaises(ValueError):d.transition(root,k,"claim")

    def test_uncertain_and_explicit_non_delivery(self):
        with tempfile.TemporaryDirectory() as v:
            root=pathlib.Path(v); i=d.store(root,"owner/repo",17,{"id":5},d.verified_videos(archive()),"roy")[0];k=i["id"]
            d.transition(root,k,"claim")
            with self.assertRaises(ValueError):d.transition(root,k,"ack","")
            self.assertEqual(d.transition(root,k,"release")["status"],"ready")
            pathlib.Path(i["path"]).write_bytes(b"corrupt")
            with self.assertRaises(ValueError):d.transition(root,k,"claim")

    def test_distinct_destination(self):
        with tempfile.TemporaryDirectory() as v:
            p=pathlib.Path(v);vid=d.verified_videos(archive())
            self.assertNotEqual(d.store(p,"owner/repo",1,{"id":5},vid,"roy")[0]["id"],d.store(p,"owner/repo",1,{"id":5},vid,"other")[0]["id"])

    def test_wait_exact_run_success_failure_timeout(self):
        gh=d.GitHub("owner/repo","dummy")
        with patch.object(gh,"obj",return_value={"id":42,"status":"completed","conclusion":"success"}):
            self.assertEqual(gh.wait(42,0,5)["id"],42)
        with patch.object(gh,"obj",return_value={"id":42,"status":"completed","conclusion":"failure"}):
            with self.assertRaises(ValueError):gh.wait(42,0,5)
        with patch.object(gh,"obj",return_value={"id":42,"status":"in_progress"}):
            with self.assertRaises(TimeoutError):gh.wait(42,0,5)

    def test_artifact_selection_and_digest(self):
        gh=d.GitHub("owner/repo","dummy");b=archive()
        a={"id":5,"name":"render-production-42","size_in_bytes":len(b),"digest":"sha256:"+d.sha(b),"workflow_run":{"id":42}}
        with patch.object(gh,"obj",return_value={"total_count":1,"artifacts":[a]}),patch.object(gh,"get",return_value=b):
            self.assertEqual(gh.artifact(42)[0]["id"],5)
        with patch.object(gh,"obj",return_value={"total_count":1,"artifacts":[a]}),patch.object(gh,"get",return_value=b+b"x"):
            with self.assertRaises(ValueError):gh.artifact(42)

    def test_redirect_drops_authorization(self):
        req=urllib.request.Request("https://api.github.com/example",headers={"Authorization":"Bearer secret"})
        r=d.SafeRedirect().redirect_request(req,None,302,"",{},"https://example.blob.core.windows.net/test")
        self.assertIsNone(r.get_header("Authorization"))
        with self.assertRaises(ValueError):d.SafeRedirect().redirect_request(req,None,302,"",{},"https://untrusted.example/test")

if __name__=="__main__":unittest.main()
