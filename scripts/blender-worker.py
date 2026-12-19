"""Local Blender worker. Launch with Blender --background FILE --python this script -- OPTIONS."""
import argparse
import bpy
import hashlib
import json
import pathlib
import sys

argv=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
p=argparse.ArgumentParser()
p.add_argument("--out",required=True)
p.add_argument("--start",required=True,type=int)
p.add_argument("--end",required=True,type=int)
p.add_argument("--scale",type=int,choices=[25,50,75,100],default=50)
p.add_argument("--device",choices=["CPU","SCENE"],default="CPU")
a=p.parse_args(argv)
if a.start>a.end or a.end-a.start>100000:
    raise ValueError("Invalid frame range")
source=pathlib.Path(bpy.data.filepath)
if not source.is_file():
    raise ValueError("Open a saved .blend file first")
s=bpy.context.scene
if s.camera is None:
    raise ValueError("Scene has no active camera")
if a.device=="CPU" and s.render.engine=="CYCLES":
    s.cycles.device="CPU"
s.render.resolution_percentage=a.scale
s.render.image_settings.file_format="PNG"
s.render.use_file_extension=True
s.render.image_settings.color_mode="RGB"
s.render.use_stamp=False
# Animation data should be baked and external files packed before submission.
h=hashlib.sha256()
with source.open("rb") as f:
    for chunk in iter(lambda:f.read(1024*1024),b""):
        h.update(chunk)
out=pathlib.Path(a.out).resolve()
out.mkdir(parents=True,exist_ok=True)
m={"source_sha256":h.hexdigest(),"scene":s.name,"start":a.start,"end":a.end,"scale":a.scale,"device":a.device,"engine":s.render.engine,"fps":s.render.fps/s.render.fps_base,"blender":bpy.app.version_string}
manifest=out/"manifest.json"
if manifest.exists():
    if json.loads(manifest.read_text())!=m:
        raise ValueError("Different source or settings: choose a new output directory")
else:
    if any(out.iterdir()):
        raise ValueError("Choose an empty output directory")
    manifest.write_text(json.dumps(m,indent=2))
def valid(path):
    if not path.is_file() or path.stat().st_size<50:
        return False
    with path.open("rb") as f:
        if f.read(8)!=b"\x89PNG\r\n\x1a\n":
            return False
        f.seek(-12,2)
        return f.read()==b"\x00\x00\x00\x00IEND\xaeB\x60\x82"
for i in range(a.start,a.end+1):
    # Reindex starting at zero so FFmpeg can encode a selected range.
    target=out/("f%06d.png"%(i-a.start))
    if valid(target):
        print("RESUME",i,flush=True)
        continue
    temp=target.with_name(target.stem+".part.png")
    s.frame_set(i)
    s.render.filepath=str(temp)
    print("RENDER",i,"/",a.end,flush=True)
    bpy.ops.render.render(write_still=True)
    if not valid(temp):
        raise RuntimeError("Invalid rendered image: "+str(temp))
    temp.replace(target)
    print("SAVED",i,flush=True)
print("COMPLETE",a.end-a.start+1,"frames",flush=True)
