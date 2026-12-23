import os,sys,shutil
from pathlib import Path as P
os.environ['DOF']='1'
sys.path.insert(0,'lab66')
import capture as c
from tempfile import TemporaryDirectory
with TemporaryDirectory() as tmp:
 t=P(tmp)
 for item in ('scenes','node_modules','lab66','chromium'):
  (t/item).symlink_to(P(item).resolve())
 shutil.copytree(c.root,t/c.root)
 (t/c.root/'0176.png').write_bytes(b'bad')
 import subprocess
 subprocess.run([sys.executable,'lab66/capture.py'],cwd=t,check=True)
 print('identical',c.digest(t/c.root/'0176.png')==c.digest(c.root/'0176.png'))
