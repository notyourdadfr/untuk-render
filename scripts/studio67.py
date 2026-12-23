import os,sys,json,hashlib,math,shutil,time,subprocess,concurrent.futures
from pathlib import Path as P
from urllib.parse import urlsplit,unquote,urlencode
from playwright.sync_api import sync_playwright
import queue_v42 as q
from studio66 import ff,cmd,scan,labels
root=P.cwd()
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(P(p).read_text())
def load():
 x=read(os.getenv('REQUEST','studio67/request.json'))
 res=x.get('resolution','720x1280')
 fps=x.get('fps',24)
 if not q.ID.fullmatch(x['scene']) or not q.ID.fullmatch(x['id']) or res not in q.SIZES or fps not in (6,12,24):raise ValueError('Invalid scene/id/resolution/fps')
 x.update(resolution=res,fps=fps)
 return x

def visit(x,fn):
 scene=root/'scenes'/x['scene']
 w,h=map(int,x['resolution'].split('x'))
 roots={'/scene/':scene,'/scenes/'+x['scene']+'/':scene,'/assets/':root/'assets','/vendor/three/':root/'node_modules/three','/studio67/':root/'studio67'}
 def serve(r):
  u=urlsplit(r.request.url)
  if u.netloc!='localhost':return r.abort()
  path=unquote(u.path)
  if path in ['/__v4/camera-v4.mjs','/__v4/lighting-v4.mjs','/__v4/validation-v4.mjs']:
   return r.fulfill(path='scripts/'+P(path).name,content_type='text/javascript')
  for prefix,base in roots.items():
   if path.startswith(prefix):
    file=(base/path[len(prefix):]).resolve()
    if file.is_relative_to(base.resolve()) and file.is_file():
     return r.fulfill(path=str(file),**({'content_type':'text/javascript'} if file.suffix in ['.mjs','.js'] else {}))
  return r.fulfill(status=404,body='Missing local asset')
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
  try:
   page=b.new_page(viewport=dict(width=w,height=h),service_workers='block')
   errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('response',lambda r:errors.append(r.url) if r.status>=400 and not r.url.endswith('/favicon.ico') else None)
   page.on('requestfailed',lambda r:errors.append('Failed resource: '+r.url[:160]) if r.resource_type in ('script','stylesheet','font','image') else None)
   page.route('**/*',serve)
   args=urlencode(dict(render=1,w=w,h=h,rs=1,aa=1,shadow=1,camera=x.get('camera','scene'),profile=x.get('profile','original'),fx=x.get('fx','basic')))
   page.goto('http://localhost/scenes/'+x['scene']+'/index.html?'+args,wait_until='domcontentloaded')
   page.wait_for_function("window.__ready===true || window.__studio67?.ready===true",timeout=60000)
   page.evaluate("async()=>{await (window.__studio67||window.__studioV4)?.prepare?.()}")
   validator=P('scripts/validation-v4.mjs').read_text().replace('export function','function')
   caps=page.evaluate('()=>{'+validator+'\nreturn '+P('studio67/adapter.js').read_text()+'}')
   if x.get('strict') and not caps['pose']:raise ValueError('strict requested without pose probe')
   def seek(i):
    result=page.evaluate("i=>window.__seek67(i)",i/x['fps'])
    if errors or result['issues']:raise ValueError(f"Frame {i}: {errors[:2]} {result['issues'][:3]}")
    return result
   return fn(page,caps,seek)
  except Exception:
   if errors:print(errors[:3],flush=True)
   raise
  finally:b.close()

def detect(x):
 def probe(page,caps,seek):
  seek(0)
  return caps
 return visit(x,probe)

def plan(x,caps):
 fps=x['fps']; dur=x.get('duration') or caps['duration']
 if not dur:raise ValueError('Set duration in request or scene metadata')
 if caps['duration'] and dur>caps['duration']+1e-6:raise ValueError('Request exceeds scene duration')
 defaults=dict(strict=False,profile='original',camera='scene',fx='basic',
    calibration_start=0,calibration_duration=.5,max_chunk_seconds=q.SIZES[x['resolution']],budget_seconds=9000,max_retries=1)
 raw={k:x.get(k,v) for k,v in defaults.items()}
 raw.update({k:x[k] for k in ['id','scene','fps','resolution']},duration=dur)
 req=q.validate(raw);n=req['frames']
 if n<6:raise ValueError('Need six frames')
 count=x.get('shards',max(math.ceil(n/req['max_frames']),min(8,math.ceil(dur/5))))
 if type(count)!=int or not 1<=count<=min(24,n) or math.ceil(n/count)>req['max_frames']:raise ValueError('Invalid shards')
 parts=[[i*n//count,(i+1)*n//count-i*n//count] for i in range(count)]
 keys=x.get('keys',[round(i*(n-1)/5) for i in range(6)])
 if isinstance(keys,dict):keys=[keys[k] for k in labels]
 if len(keys)!=6 or len(set(keys))!=6 or any(type(i)!=int or not 0<=i<n for i in keys):raise ValueError('Expected six distinct frame indices')
 files=[P('package-lock.json'),P('.github/workflows/studio67.yml')]
 for base in [P('scenes')/x['scene'],P('assets'),P('studio67'),P('scripts')]:
  files.extend(p for p in base.rglob('*') if p.is_file() and p!=P('studio67/request.json') and '__pycache__' not in p.parts)
 source=hashlib.sha256(json.dumps([raw,keys,[(str(p),digest(p)) for p in sorted(files) if p.exists()]],sort_keys=True).encode()).hexdigest()
 return dict(request=x,req=req,parts=parts,keys=keys,source=source,caps=caps)

def capture(job,ids,dest):
 from PIL import Image
 x=job['request'];req=job['req'];dest.mkdir(parents=True,exist_ok=True)
 size=tuple(map(int,x['resolution'].split('x')))
 start=time.monotonic()
 def hit(i):
  p=dest/f'{i:06}.png'
  try:
   m=read(p.with_suffix('.json'))
   if m['source']!=job['source'] or m['frame']!=i or m['sha']!=digest(p):return False
   with Image.open(p) as im:
    if im.size!=size:return False
    im.verify()
   return True
  except Exception:return False
 def run(page,caps,seek):
  for j,i in enumerate(ids):
   if hit(i):continue
   result=seek(i)
   p=dest/f'{i:06}.png'
   page.screenshot(path=str(p),timeout=60000)
   q.save(p.with_suffix('.json'),dict(source=job['source'],frame=i,sha=digest(p),qc=result))
   if not hit(i):raise ValueError(f'Invalid capture {i}')
   elapsed=time.monotonic()-start
   if j%5==0 or j+1==len(ids):print(f'{dest} {j+1}/{len(ids)} {(j+1)/len(ids):.1%} {60*(j+1)/elapsed:.1f} fpm ETA {elapsed*(len(ids)-j-1)/(j+1):.0f}s',flush=True)
 for attempt in range(req['max_retries']+1):
  try:
   if not all(hit(i) for i in ids):visit(x,run)
   else: print(f'{dest} cache hit {len(ids)}/{len(ids)}')
   return
  except Exception as e:
   print('Capture failure:',e,flush=True)
   if attempt==req['max_retries']:raise

def preview(job):
 folder=P('preview')
 capture(job,job['keys'],folder)
 for j,i in enumerate(job['keys']):
  f=folder/f'{i:06}.png'
  if not scan(f)[0]:raise ValueError(f'Black preview frame {i}')
  shutil.copy(f,folder/f'key{j}.png')
 w,h=map(int,job['req']['resolution'].split('x'))
 ff('-i',folder/'key%d.png','-vf',f'scale=270:{270*h//w},tile=3x2','-frames:v',1,folder/'sheet.jpg')
 q.save(folder/'review.json',job)

def shard(job,i):
 a,n=job['parts'][i];req=job['req']
 cache=P('cache67')/job['source']/str(i)
 capture(job,range(a,a+n),cache)
 out=P('parts')/str(i);out.mkdir(exist_ok=True,parents=True)
 f=out/'clip.mp4'
 ff('-framerate',req['fps'],'-start_number',a,'-i',cache/'%06d.png','-frames:v',n,'-an','-c:v','libx264','-threads',2,'-crf',17,'-pix_fmt','yuv420p',f)
 q.save(out/'meta.json',dict(source=job['source'],start=a,count=n,sha=digest(f),checks=sum(read(cache/f'{k:06}.json')['qc']['checks'] for k in range(a,a+n))))

def package(job):
 x=job['request'];req=job['req'];fps=req['fps'];n=req['frames']
 w,h=map(int,req['resolution'].split('x'))
 target=P('delivery67')
 target.mkdir(exist_ok=True)
 files=[];checks={};pose=0;cursor=0
 for i,(a,count) in enumerate(job['parts']):
  folder=P('parts')/str(i);f=folder/'clip.mp4';meta=read(folder/'meta.json')
  if a!=cursor or [meta[k] for k in ('source','start','count','sha')]!=[job['source'],a,count,digest(f)]:raise ValueError(f'Wrong shard {i}')
  actual=int(cmd('ffprobe','-v','error','-count_frames','-select_streams','v:0','-show_entries','stream=nb_read_frames','-of','csv=p=0',f).strip())
  if actual!=count:raise ValueError(f'Shard {i}: expected {count}, got {actual}')
  cursor+=count;pose+=meta['checks']
  files.append(f"file 'parts/{i}/clip.mp4'")
 if cursor!=n:raise ValueError('Incomplete timeline')
 P('concat67.txt').write_text('\n'.join(files)+'\n')
 master=target/'master.mp4';upload=target/'upload.mp4'
 ff('-f','concat','-i','concat67.txt','-c','copy','-movflags','+faststart',master)
 if x.get('audio'):
  src=P(x['audio']).resolve()
  if not src.is_relative_to((root/'assets').resolve()) or not src.is_file():raise ValueError('Missing audio under assets/')
  ff('-i',master,'-i',src,'-map','0:v','-map','1:a:0','-c:v','copy','-c:a','aac','-af','loudnorm=I=-14:TP=-1.5:LRA=11','-ar',48000,'-t',n/fps,'-movflags','+faststart',upload)
 else:shutil.copy(master,upload)
 probe=json.loads(cmd('ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',upload))
 v=probe['streams'][0]
 dark,crops=scan(upload)
 checks.update(decode=True,frames=int(v['nb_read_frames'])==n,size=[v['width'],v['height']]==[w,h],
   duration=abs(float(probe['format']['duration'])-n/fps)<.075,fps=v['r_frame_rate']==f'{fps}/1',
   black_free=dark,inset_free=bool(crops) and sum(int(a)<.9*w and int(b)<.9*h for a,b,_,_ in crops)<.2*n)
 if x.get('audio'):
  log=subprocess.run(['ffmpeg','-i',str(upload),'-vn','-af','loudnorm=print_format=json','-f','null','-'],capture_output=True,text=True,check=True).stderr
  audio=json.loads(log[log.rfind('{'):log.rfind('}')+1])
  checks.update(loudness=abs(float(audio['input_i'])+14)<=1,peak=float(audio['input_tp'])<=-1,audio_length=abs(float(probe['streams'][1]['duration'])-n/fps)<.1)
  q.save(target/'audio.json',audio)
 q.save(target/'qc.json',dict(checks=checks,pose_checks=pose,capabilities=job['caps'],audio='mix' if x.get('audio') else 'silent',frames=n,sha256=digest(upload)))
 print(checks)
 if not all(checks.values()):
  upload.rename(target/'failed-review.mp4')
  raise ValueError('QC failed')
 ff('-i',master,'-vf',f"select=eq(n\\,{job['keys'][0]})",'-frames:v',1,target/'cover.png')
 ff('-i',master,'-vf',f"select=not(mod(n\\,{math.ceil(n/12)})),scale=180:320,tile=4x3",'-frames:v',1,target/'contact.jpg')
 for name in ['caption','pin']:(target/(name+'.txt')).write_text(x.get(name,''))
 q.save(target/'manifest.json',job)
 shutil.make_archive('studio67-output','zip',target)

def init():
 P('studio67-output.zip').unlink(missing_ok=True)
 for file in ('upload.mp4','failed-review.mp4','audio.json','qc.json'):
  (P('delivery67')/file).unlink(missing_ok=True)
 x=load()
 if x.get('audio') and x.get('silent'):raise ValueError('Choose either an audio input or silent output')
 if x.get('mode','auto') not in ['auto','preview','full']:raise ValueError('Unknown mode')
 j=plan(x,detect(x))
 q.save('job67.json',j)
 if x.get('mode')=='full':
  if x.get('approved_digest')!=j['source']:raise ValueError('Preview stale or missing')
 else:preview(j)
 if 'GITHUB_OUTPUT' in os.environ:
  with open(os.environ['GITHUB_OUTPUT'],'a') as f:
   print('matrix='+json.dumps(list(range(len(j['parts'])))),file=f)
   print('mode='+x.get('mode','auto'),file=f)
   print('source='+j['source'],file=f)
 return j

if __name__=='__main__':
 op=sys.argv[1]
 if op in ('init','local'):
  j=init()
  if op=='local' and j['request'].get('mode')!='preview':
   with concurrent.futures.ThreadPoolExecutor(2) as pool:list(pool.map(lambda i:shard(j,i),range(len(j['parts']))))
   package(j)
 elif op=='shard':shard(read('job67.json'),int(sys.argv[2]))
 elif op=='package':package(read('job67.json'))
 else:raise ValueError(op)
