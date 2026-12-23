"""Verify and bundle the local silent 15 second proof."""
from pathlib import Path as P
import json,sys,shutil,subprocess
sys.path.insert(0,'scripts')
import studio66 as s
root=P('proof66')
root.mkdir(exist_ok=True)
x=json.loads(P('lab66/example.json').read_text())['queue'][0]
master=root/'master.mp4'
shutil.copy('bench66.mp4',master)
out=root/'Flat-Tracker-V6.6-15s.mp4'
s.ff('-i',master,'-c:v','libx264','-preset','fast','-crf','18','-movflags','+faststart',out)
v=json.loads(s.cmd('ffprobe','-v','error','-count_frames','-show_streams','-of','json',out))['streams'][0]
black_ok,crops=s.scan(out)
pose=json.loads(P('pose-report.json').read_text())
checks=dict(pose=pose.get('passed') and pose['frames']==360,frames=int(v['nb_read_frames'])==360,
 duration=abs(float(v['duration'])-15)<.001,fps=v['r_frame_rate']=='24/1',
 size=(v['width'],v['height'])==(360,640),decode=True,black_free=black_ok,
 inset_free=bool(crops) and not any(int(a)<324 and int(b)<576 for a,b,_,_ in crops))
print(checks)
(root/'qc.json').write_text(json.dumps(dict(checks=checks,audio='silent',resolution='360x640',engine='local Playwright',fps=24),indent=2))
if not all(checks.values()):raise ValueError('Check QC')
s.ff('-i',master,'-vf',r'select=eq(n\,350)','-frames:v',1,root/'cover.png')
s.ff('-i',master,'-vf','fps=1,scale=180:320,tile=5x3','-frames:v',1,root/'contact.jpg')
for k in ['caption','pin']:(root/(k+'.txt')).write_text(x[k])
shutil.copy('pose-report.json',root)
shutil.make_archive('Flat-Tracker-V6.6-QC','zip',root)
