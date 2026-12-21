#!/usr/bin/env python3
"""Bounded, serial production queue. V4 render engine remains unchanged."""
import argparse
import hashlib
import json
import math
import os
import pathlib
import re
import shutil
import signal
import subprocess
import sys
import time

ROOT=pathlib.Path(__file__).resolve().parents[1]
SIZES={"360x640":60,"540x960":30,"720x1280":20,"1080x1920":10}
PROFILES={"original","workshop","daylight","night"}
CAMERAS={"scene","director","hero","macro","tracking","overview"}
ID=re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,59}$")
MAX_BUDGET=9000
MAX_FRAMES=2880
MAX_CHUNKS=24

def save(path,data):
    path=pathlib.Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix(path.suffix+".part");tmp.write_text(json.dumps(data,indent=2)+"\n");os.replace(tmp,path)

def read(path):
    return json.loads(pathlib.Path(path).read_text())

def digest(p):
    with pathlib.Path(p).open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()

def number(v,lo,hi,key):
    if type(v) not in (int,float) or not math.isfinite(v) or not lo<=v<=hi:
        raise ValueError("Invalid "+key)
    return v

def frame_count(v,fps,key):
    n=number(v,0,120,key)*fps
    if abs(n-round(n))>1e-5:raise ValueError(key+" must align to frame grid")
    return round(n)

def validate(raw):
    required={"id","scene","duration","fps","resolution","fx","profile","camera","strict","calibration_start","calibration_duration","max_chunk_seconds","budget_seconds","max_retries"}
    if set(raw)!=required:raise ValueError("Request fields must match schema exactly")
    if not isinstance(raw["id"],str) or not ID.fullmatch(raw["id"]) or not isinstance(raw["scene"],str) or not ID.fullmatch(raw["scene"]):raise ValueError("Invalid id/scene")
    if not (ROOT/"scenes"/raw["scene"]/"index.html").is_file():raise ValueError("Scene not committed")
    if raw["resolution"] not in SIZES or type(raw["fps"]) is not int or raw["fps"] not in (6,12,24):raise ValueError("Unsupported quality")
    if raw["fx"] not in ("basic","advanced") or raw["profile"] not in PROFILES or raw["camera"] not in CAMERAS or type(raw["strict"]) is not bool:raise ValueError("Invalid render options")
    fps=raw["fps"];n=frame_count(raw["duration"],fps,"duration");cal_start=frame_count(raw["calibration_start"],fps,"calibration_start");cal=frame_count(raw["calibration_duration"],fps,"calibration_duration")
    if not fps//2<=n<=MAX_FRAMES or not fps//2<=cal<=5*fps or cal_start+cal>n:raise ValueError("Invalid episode or calibration range")
    max_chunk=number(raw["max_chunk_seconds"],.5,SIZES[raw["resolution"]],"max_chunk_seconds")
    if max_chunk*fps!=round(max_chunk*fps):raise ValueError("Chunk cap must align to frame grid")
    w,h=map(int,raw["resolution"].split("x"));max_frames=min(round(max_chunk*fps),720,math.floor(2.1e9/(w*h*4)))
    if cal>max_frames:raise ValueError("Calibration exceeds chunk cap")
    if type(raw["budget_seconds"]) is not int or not 60<=raw["budget_seconds"]<=MAX_BUDGET:raise ValueError("Invalid budget_seconds")
    if type(raw["max_retries"]) is not int or raw["max_retries"] not in (0,1):raise ValueError("At most one retry per chunk")
    if math.ceil(n/max_frames)>MAX_CHUNKS:raise ValueError("At least "+str(math.ceil(n/max_frames))+" chunks would exceed cap")
    return {**raw,"frames":n,"calibration_frame":cal_start,"calibration_frames":cal,"max_frames":max_frames}

def plan(req,rate,remaining,overhead=20):
    """Select the largest bounded shot <= cap that fits per-shot time and total budget."""
    rate=number(rate,.00001,900,"measured seconds/frame")
    overhead=number(overhead,0,900,"measured overhead")
    remaining=number(remaining,0,MAX_BUDGET,"remaining budget")
    fps=req["fps"];conservative=1.35*rate
    choices=sorted({req["max_frames"],*[round(x*fps) for x in (10,5,2,1,.5) if round(x*fps)<=req["max_frames"]]},reverse=True)
    for size in choices:
        n=math.ceil(req["frames"]/size)
        # Reserve one retry in forecast; additional retries are still subject to hard budget.
        estimate=req["frames"]*conservative+n*(overhead+10)+req["max_retries"]*(size*conservative+overhead+10)+30
        if n<=MAX_CHUNKS and size*conservative+overhead+10<=750 and estimate<=remaining:
            counts=[min(size,req["frames"]-i) for i in range(0,req["frames"],size)]
            if len(counts)>1 and counts[-1]<fps//2:
                delta=fps//2-counts[-1]
                if counts[-2]-delta<fps//2:continue
                counts[-2]-=delta;counts[-1]+=delta
            chunks=[];start=0
            for count in counts:
                chunks.append({"start_frame":start,"frames":count});start+=count
            return {"chunk_frames":size,"estimated_seconds":round(estimate,2),"seconds_per_frame":rate,"chunks":chunks}
    raise ValueError("Calibration gate: no chunk plan fits time, frame and retry budget")

class Budget:
    def __init__(self,seconds,started=None):self.deadline=(started if started is not None else time.time())+seconds
    def remaining(self):return max(0,self.deadline-time.time())
    def run(self,args,*,max_seconds=None,env=None,capture=False):
        left=self.remaining()
        if left<1:raise TimeoutError("Budget exhausted before stage")
        timeout=min(left,max_seconds) if max_seconds else left
        proc=subprocess.Popen(args,cwd=ROOT,env=env,start_new_session=True,stdout=subprocess.PIPE if capture else None,stderr=subprocess.PIPE if capture else None,text=capture)
        try:out,err=proc.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            try:os.killpg(proc.pid,signal.SIGTERM)
            except ProcessLookupError:pass
            try:proc.communicate(timeout=3)
            except subprocess.TimeoutExpired:
                try:os.killpg(proc.pid,signal.SIGKILL)
                except ProcessLookupError:pass
                proc.communicate()
            raise TimeoutError("Stage exceeded wall-time budget")
        if proc.returncode:raise RuntimeError("Stage failed: "+args[0]+" status "+str(proc.returncode)+((": "+err[-500:]) if err else ""))
        return out

def checked_video(out,req,n):
    g=read(out/"guardian.json");m=read(out/"manifest.json");p=out/"final.mp4"
    w,h=map(int,req["resolution"].split("x"))
    if g.get("status")!="passed" or g.get("job")!=m.get("job") or m.get("count")!=n or g.get("frames")!=n or g.get("fps")!=req["fps"] or g.get("resolution")!=[w,h] or g.get("audio")!="none" or g.get("sha256")!=digest(p) or g.get("bytes")!=p.stat().st_size:
        raise ValueError("Chunk failed independent integrity gate")
    return g

def clean_frames(out):
    for child in out.iterdir():
        if re.fullmatch(r"f\d{6}\.(png|json|pose\.json)",child.name):child.unlink()

def render(req,start,n,out,budget,report,tag,retries):
    if not out.is_dir():out.mkdir(parents=True)
    job={k:req[k] for k in ("scene","resolution","fps","fx","profile","camera","strict")}
    job.update(start=start/req["fps"],duration=n/req["fps"],audio="none",ss=1,crf=18)
    jobfile=out.parent/(out.name+".job.json");save(jobfile,job)
    env={**os.environ,"GITHUB_ACTIONS":"true","RENDER_HOSTED_PRODUCTION":"1"}
    # Child never needs tokens for local scene rendering.
    for k in ("GH_TOKEN","GITHUB_TOKEN","ACTIONS_RUNTIME_TOKEN"):env.pop(k,None)
    for attempt in range(retries+1):
        t=time.monotonic()
        try:
            if budget.remaining()<15:raise TimeoutError("Insufficient stage budget")
            budget.run(["node","scripts/job-v4.mjs",str(jobfile),str(out)],max_seconds=1000,env=env)
            g=checked_video(out,req,n);elapsed=time.monotonic()-t
            report["events"].append({"chunk":tag,"attempt":attempt+1,"status":"passed","elapsed_seconds":round(elapsed,3),"frames":n,"render_seconds":g["renderSeconds"]})
            save(out.parent.parent/"queue-report.json",report)
            return g,elapsed,out
        except Exception as e:
            report["events"].append({"chunk":tag,"attempt":attempt+1,"status":"failed","error":str(e)[:500]})
            save(out.parent.parent/"queue-report.json",report)
            if attempt==retries or budget.remaining()<15:raise
            # Retain failed attempt logs; retry in fresh folder. No stale lock deletion or unsafe partial reuse.
            clean_frames(out)
            out=out.with_name(out.name+"-retry");out.mkdir(parents=True,exist_ok=True)

def assemble(req,parts,out,budget,identity):
    out.mkdir(parents=True,exist_ok=True);paths=[]
    for i,(p,n) in enumerate(parts):
        checked_video(p,req,n);paths.append(p/"final.mp4")
    if sum(n for _,n in parts)!=req["frames"]:raise ValueError("Timeline gap or overlap")
    listed=out/"concat.txt"
    # Generated internal directory names only. Refuse quote/newline to prevent ffmpeg list injection.
    for p in paths:
        if "'" in str(p) or "\n" in str(p):raise ValueError("Unsafe concat path")
    listed.write_text("".join("file '"+str(p.resolve())+"'\n" for p in paths))
    final=out/"final.mp4"
    budget.run(["ffmpeg","-v","error","-y","-f","concat","-safe","0","-i",str(listed),"-map","0:v:0","-c","copy","-movflags","+faststart",str(final)],max_seconds=120)
    p=json.loads(budget.run(["ffprobe","-v","error","-count_frames","-show_entries","stream=codec_type,codec_name,width,height,nb_read_frames,r_frame_rate:format=duration","-of","json",str(final)],max_seconds=120,capture=True))
    v=p["streams"];w,h=map(int,req["resolution"].split("x"));n=req["frames"];fps=req["fps"]
    if len(v)!=1 or v[0]["codec_type"]!="video" or v[0]["codec_name"]!="h264" or [v[0]["width"],v[0]["height"]]!=[w,h] or int(v[0]["nb_read_frames"])!=n or v[0]["r_frame_rate"]!=str(fps)+"/1" or abs(float(p["format"]["duration"])-n/fps)>1/fps+.02:raise ValueError("Final assembly verification failed")
    budget.run(["ffmpeg","-v","error","-xerror","-i",str(final),"-f","null","-"],max_seconds=180)
    if final.stat().st_size>150*1024*1024:raise ValueError("Video exceeds V4.1 delivery limit")
    a=hashlib.sha256(identity.encode()).hexdigest()
    save(out/"manifest.json",{"job":a,"scene":req["scene"],"width":w,"height":h,"fps":fps,"count":n,"start":0,"duration":n/fps,"request_id":req["id"],"chunks":len(parts)})
    save(out/"guardian.json",{"status":"passed","job":a,"frames":n,"fps":fps,"resolution":[w,h],"seconds":n/fps,"bytes":final.stat().st_size,"sha256":digest(final),"audio":"none","chunks":len(parts),"limitations":"Technical verification of assembled video; visual and final audio QC remain with Muse."})

def execute(req,out,started):
    out=out.resolve();out.mkdir(parents=True,exist_ok=True)
    budget=Budget(req["budget_seconds"],started);report={"id":req["id"],"status":"running","events":[],"budget_seconds":req["budget_seconds"]}
    save(out/"queue-report.json",report)
    try:
        work=out/"work";work.mkdir(exist_ok=True)
        g,elapsed,cp=render(req,req["calibration_frame"],req["calibration_frames"],work/"calibration",budget,report,"calibration",0)
        rate=number(g["renderSeconds"],.00001,900,"calibration render time")/req["calibration_frames"]
        overhead=max(0,elapsed-g["renderSeconds"])
        report["calibration"]={"frames":req["calibration_frames"],"render_seconds":g["renderSeconds"],"elapsed_seconds":elapsed,"seconds_per_frame":rate}
        report["plan"]=plan(req,rate,budget.remaining(),overhead)
        save(out/"queue-report.json",report)
        clean_frames(cp)
        # Retain calibration video as evidence, not as part of episode output.
        parts=[]
        for i,s in enumerate(report["plan"]["chunks"],1):
            projected=s["frames"]*rate*1.35+overhead+10
            if budget.remaining()<projected+15:raise TimeoutError("Budget guardian: not enough time for next chunk and assembly")
            _,_,cp=render(req,s["start_frame"],s["frames"],work/f"chunk-{i:02d}",budget,report,f"chunk-{i:02d}",req["max_retries"])
            parts.append((cp,s["frames"]))
            # Preserve verified MP4 and JSON; free PNGs/pose sidecars to bound disk use.
            clean_frames(cp)
        assemble(req,parts,out/"final",budget,os.environ.get("GITHUB_SHA","local")+":"+req["id"])
        report["status"]="passed"
    except Exception as e:
        report["status"]="failed";report["error"]=str(e)[:1000];raise
    finally:
        report["elapsed_seconds"]=round(req["budget_seconds"]-budget.remaining(),3);save(out/"queue-report.json",report)

def main():
    p=argparse.ArgumentParser();p.add_argument("request");p.add_argument("--validate-only",action="store_true");p.add_argument("--out",default="queue-output");p.add_argument("--started",type=float,default=None);a=p.parse_args()
    req=validate(read(a.request))
    if a.validate_only:print(json.dumps(req));return
    execute(req,pathlib.Path(a.out),a.started)

if __name__=="__main__":
    try:main()
    except Exception as e:print(f"Queue failed: {e}",file=sys.stderr);sys.exit(1)
