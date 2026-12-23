"""Run with python3 v5/smoke.py. Only writes in a temporary directory."""
import tempfile,sys,os
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import studio5 as studio
with tempfile.TemporaryDirectory() as tmp:
    os.chdir(tmp)
    studio.q.ROOT=Path(tmp)
    Path("scenes/test").mkdir(parents=True)
    Path("scenes/test/index.html").touch()
    import studio5 as s,queue_v42 as q
    from pathlib import Path as P
    s.signature=lambda x:"abc"
    x=dict(id="test",scene="test",duration=44,preset="Final 1080",mode="full",keys=dict(zip(s.labels,[0,1,2,3,4,5])),caption="test",pin="test",silent=True,subtitle_boxes=[])
    req,parts=s.layout(x)
    assert len(parts)==6 and sum(p[1] for p in parts)==1056
    x.update(duration=2,preset="Draft 720",shards=4)
    req,parts=s.layout(x)
    s.ff("-f","lavfi","-i","testsrc2=s=720x1280:r=24:d=0.5","-c:v","libx264","a.mp4")
    for i,(start,n,k) in enumerate(parts):
     p=P(f"pieces/part-{i}")
     q.save(p/"range.json",[start,n,k])
     s.shutil.copy("a.mp4",p/"final.mp4")
     q.save(p/"manifest.json",dict(job="a",count=n,start=start/24,scene="test"))
     q.save(p/"guardian.json",dict(job="a",status="passed",frames=n,fps=24,resolution=[720,1280],audio="none",sha256=q.digest(p/"final.mp4"),bytes=P("a.mp4").stat().st_size))
    checks={}
    s.package(x,req,parts,checks)
    print(checks)
    assert all(checks.values())
    s.ff("-f","lavfi","-i","color=black:s=360x640:d=1","black.mp4")
    assert not s.scan("black.mp4")[0]
    x["mode"]="preview"
    req,parts=s.layout(x)
    for i,part in enumerate(parts):
     p=P(f"pieces/part-{i}")
     q.save(p/"range.json",part)
     s.shutil.copy("result/cover.png",p/(s.labels[i]+".png"))
    checks={}
    s.package(x,req,parts,checks)
    print(checks)
    assert all(checks.values())
    s.ff("-i","result/master.mp4","-vf","pad=900:1600:90:160:black","inset.mp4")
    _,crops=s.scan("inset.mp4")
    assert len(crops)>10 and crops[0]==("720","1280","90","160")
    assert s.select({"queue":[dict(id="later",deadline="2026-12-26T09:00:00Z",state="ready"),dict(id="first",deadline="2026-12-25T09:00:00Z",state="ready")]})["id"]=="first"
