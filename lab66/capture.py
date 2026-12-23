from pathlib import Path as P
from playwright.sync_api import sync_playwright
import os,sys,time,hashlib,json,concurrent.futures,subprocess,shutil
from PIL import Image
scene=P('scenes/bench66/index.html')
base=P('node_modules/three/build')
width=int(os.getenv('WIDTH','360'))
height=width*16//9
fps=int(os.getenv('FPS','24'))
count=15*fps
jobs=int(os.getenv('WORKERS','2'))
browser=os.getenv('CHROME',str(P('chromium').resolve()) if P('chromium').exists() else None)
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
if width not in (360,540,720,1080) or fps!=24 or not 1<=jobs<=8:
 raise ValueError('Expected 360/540/720/1080, 24 fps, 1–8 workers')
if not browser:
 with sync_playwright() as pw:browser=pw.chromium.executable_path
key=hashlib.sha256(str([digest(p) for p in [scene,P(__file__),base/'three.module.js',base/'three.core.js']]+[width,fps,os.getenv('DOF','0'),digest(P(browser)) if browser else 'playwright']).encode()).hexdigest()
root=P('cache66')/key
root.mkdir(parents=True,exist_ok=True)
def valid(i):
 p=root/f'{i:04}.png'
 try:
  if digest(p)!=p.with_suffix('.sha').read_text():return False
  with Image.open(p) as im:
   if im.size!=(width,height):return False
   im.verify()
  return True
 except Exception:return False
def worker(indices):
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=browser,args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader'])
  page=b.new_page(viewport=dict(width=width,height=height))
  page.on("pageerror",lambda e:print(e,flush=True))
  page.route('**/*',lambda r:r.fulfill(path=base/r.request.url.split('/')[-1],content_type='text/javascript') if r.request.url.endswith('.js') else r.fulfill(path=scene,content_type='text/html'))
  page.goto(f'http://localhost/?render=1&w={width}&h={height}&dof='+os.getenv('DOF','0'))
  page.wait_for_function('window.__ready===true',timeout=60000)
  for i in indices:
   if valid(i):continue
   for retry in range(2):
    try:
     page.evaluate('t=>setTime(t)',i/fps)
     p=root/f'{i:04}.png'
     page.screenshot(path=str(p),timeout=45000)
     p.with_suffix('.sha').write_text(digest(p))
     if not valid(i):raise ValueError('Invalid image')
     break
    except Exception as exc:
     print(i,exc,flush=True)
     if retry:raise
     page.reload()
     page.wait_for_function('window.__ready===true',timeout=60000)
   if i%10==0:
    done=len(list(root.glob('*.sha')))
    elapsed=time.time()-begin
    speed=(done-count+len(todo))/max(.001,elapsed)
    print(f'{done}/{count} {done/count:.1%} {speed*60:.1f} fpm ETA {(count-done)/max(.001,speed):.1f}s',flush=True)
  b.close()
if __name__=='__main__':
 begin=time.time()
 todo=[i for i in range(count) if not valid(i)]
 for i in todo:(root/f'{i:04}.sha').unlink(missing_ok=True)
 if todo:
  with concurrent.futures.ThreadPoolExecutor(jobs) as pool:
   list(pool.map(worker,[todo[j::jobs] for j in range(jobs)]))
 assert all(valid(i) for i in range(count))
 print(json.dumps(dict(seconds=time.time()-begin,rendered=len(todo),cached=count-len(todo),workers=jobs)))
 subprocess.run(['ffmpeg','-loglevel','error','-y','-framerate',str(fps),'-i',str(root/'%04d.png'),'-c:v','libx264','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart','bench66.mp4'],check=True)
