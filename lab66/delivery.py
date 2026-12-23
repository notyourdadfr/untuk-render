"""Build the local benchmark package only after source, pose and video checks."""
import json,sys,shutil,os,subprocess,tempfile
from pathlib import Path as P
sys.path.insert(0,'scripts')
import studio66 as s
import capture as c

def verify():
    pose=json.loads(P('pose-report.json').read_text())
    if not (pose.get('passed') and pose['frames']==c.count and pose['seekChecks']==12
            and pose['sceneSha256']==c.digest(c.scene) and not pose['failures']):
        raise ValueError('Missing, stale or failed pose check')
    if not all(c.valid(i) for i in range(c.count)):
        raise ValueError('Incomplete cache. Resume with matching WIDTH and DOF.')
    return pose

def pack():
    pose=verify()
    x=json.loads(P('lab66/example.json').read_text())['queue'][0]
    with tempfile.TemporaryDirectory(dir='.') as tmp:
        root=P(tmp)
        master=root/'master.mp4'
        out=root/'Flat-Tracker-V6.6.2.mp4'
        # Rebuild from the validated cache so an old MP4 cannot enter this package.
        s.ff('-framerate',c.fps,'-i',c.root/'%04d.png','-frames:v',c.count,
             '-c:v','libx264','-crf',15,'-pix_fmt','yuv420p','-movflags','+faststart',master)
        s.ff('-i',master,'-c:v','libx264','-preset','fast','-crf',17,'-movflags','+faststart',out)
        v=json.loads(s.cmd('ffprobe','-v','error','-count_frames','-show_streams','-of','json',out))['streams'][0]
        black_ok,crops=s.scan(out)
        import itertools
        hashes=[(c.root/f'{i:04}.sha').read_text() for i in range(c.count)]
        longest=max(len(list(g)) for _,g in itertools.groupby(hashes))
        checks=dict(pose=True,frames=int(v['nb_read_frames'])==c.count,
            duration=abs(float(v['duration'])-15)<.001,fps=v['r_frame_rate']=='24/1',
            size=(v['width'],v['height'])==(c.width,c.height),decode=True,black_free=black_ok,
            inset_free=bool(crops) and not any(int(a)<.9*c.width and int(b)<.9*c.height for a,b,_,_ in crops),
            no_half_second_freeze=longest<12)
        print(checks, 'Longest identical sequence',longest)
        if not all(checks.values()):raise ValueError('QC failed')
        (root/'qc.json').write_text(json.dumps(dict(checks=checks,audio='silent',resolution=f'{c.width}x{c.height}',
            cache=c.key,engine='local Playwright',fps=24,longest_identical=longest,sha256=c.digest(out)),indent=2))
        s.ff('-i',master,'-vf',r'select=eq(n\,350)','-frames:v',1,root/'cover.png')
        s.ff('-i',master,'-vf','fps=1,scale=180:320,tile=5x3','-frames:v',1,root/'contact.jpg')
        for k in ['caption','pin']:(root/(k+'.txt')).write_text(x[k])
        shutil.copy('pose-report.json',root)
        shutil.make_archive('Flat-Tracker-V6.6.2-QC','zip',root)
        shutil.copy(out,out.name)
        shutil.copy(root/'contact.jpg','qc-final.jpg')
if __name__=='__main__':pack()
