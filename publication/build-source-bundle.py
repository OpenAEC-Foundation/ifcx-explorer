"""Collect the pinned source payload. No original project dossier or Git metadata is copied."""
import argparse,base64,concurrent.futures,gzip,hashlib,io,json,os,pathlib,shutil,subprocess,tarfile,urllib.request,tempfile,re
R=pathlib.Path(__file__).resolve().parents[1]
SCRATCH=pathlib.Path(os.environ.get('IFCX_SOURCE_WORK',str(R/'.studio-dev/source-delivery')))
def sha(b): return hashlib.sha256(b).hexdigest()
def write(p,b):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b if isinstance(b,bytes) else b.encode())
def js(p): return json.loads(p.read_text(encoding='utf-8-sig'))
def run(args,cwd=None,**kw): return subprocess.run(args,cwd=cwd or R,check=True,**kw)
def extract(archive,target):
 target.mkdir(parents=True,exist_ok=True)
 with tarfile.open(archive) as t:
  for f in t.getmembers():
   if not (f.isfile() or f.isdir()) or f.name.startswith('/') or '..' in pathlib.PurePosixPath(f.name).parts: raise ValueError('Unsafe source archive: '+f.name)
  t.extractall(target,filter='data')
def tree(repo,commit,dest,patch=None):
 if subprocess.check_output(['git','rev-parse','HEAD'],cwd=repo,text=True,encoding='utf-8').strip()!=commit: raise ValueError('Unpinned '+str(repo))
 archive=SCRATCH/(dest.name+'.tar');run(['git','archive','--format=tar','--output',str(archive),commit],cwd=repo);extract(archive,dest)
 if patch:
  env={**os.environ,'GIT_CEILING_DIRECTORIES':str(dest.parent)}
  run(['git','-c','core.autocrlf=false','apply','--ignore-space-change',str(patch)],cwd=dest,env=env)
 # Exact Git trees plus reviewed patch; never copy working-directory/untracked files.
 return {'repository':subprocess.check_output(['git','remote','get-url','origin'],cwd=repo,text=True,encoding='utf-8').strip(),'commit':commit}
def npm_packages(stage):
 packages={}
 for app,sub in [('calc',''),('planner',''),('pile','apps/pile-plan-studio')]:
  lock=js(R/'.studio-dev'/app/sub/'package-lock.json')
  for name,p in lock['packages'].items():
   if not name or p.get('link') or p.get('inBundle') or p.get('dev') or p.get('os') or p.get('cpu'): continue
   url=p.get('resolved');integrity=p.get('integrity')
   if not url or not integrity or not url.startswith('https://registry.npmjs.org/'): raise ValueError('Unpinned npm '+name)
   packages[url]={'url':url,'integrity':integrity}
 cache=R/'.studio-dev/source-npm';cache.mkdir(exist_ok=True)
 def fetch(p):
  name=sha(p['url'].encode())+'.tgz';f=cache/name
  if not f.exists():
   with urllib.request.urlopen(p['url'],timeout=60) as response: write(f,response.read())
  b=f.read_bytes();terms=p['integrity'].split();valid=False
  for term in terms:
   alg,expected=term.split('-',1)
   if alg in ('sha512','sha256','sha1') and base64.b64encode(hashlib.new(alg,b).digest()).decode()==expected: valid=True
  if not valid: raise ValueError('npm integrity: '+p['url'])
  write(stage/'npm'/name,b)
  return {**p,'path':'npm/'+name,'sha256':sha(b),'bytes':len(b)}
 with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
  results=[]
  for n,p in enumerate(pool.map(fetch,sorted(packages.values(),key=lambda p:p['url'])),1):
   results.append(p)
   if n%100==0: print('npm',n,'/',len(packages),flush=True)
 keep={r['path'].split('/')[-1] for r in results}
 for old in (stage/'npm').glob('*.tgz'):
  if old.name not in keep: old.unlink()
 write(stage/'npm/index.json',json.dumps(results,indent=2)+'\n')
 return len(results)
def inventory(root):
 out=[]
 for p in sorted(root.rglob('*')):
  if p.is_symlink(): raise ValueError('Symlink: '+str(p))
  if p.is_file():
   rel=p.relative_to(root).as_posix()
   if any(x in ['.git','.env','.env.local','.npmrc'] for x in p.relative_to(root).parts): raise ValueError('Private file: '+rel)
   out.append({'path':rel,'bytes':p.stat().st_size,'sha256':sha(p.read_bytes())})
 return out
def pack(stage,output):
 with output.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0,compresslevel=6) as gz,tarfile.open(fileobj=gz,mode='w|') as t:
  for p in sorted(stage.rglob('*')):
   if not p.is_file(): continue
   name=p.relative_to(stage).as_posix();i=t.gettarinfo(str(p),arcname=name);i.uid=i.gid=0;i.uname=i.gname='';i.mtime=0
   with p.open('rb') as b:
    executable=b.read(2)==b'#!' or bool(i.mode & 0o111);b.seek(0);i.mode=0o755 if executable else 0o644;t.addfile(i,b)
def collect():
 SCRATCH.mkdir(parents=True,exist_ok=True)
 stage=pathlib.Path(tempfile.mkdtemp(prefix='ifcx-src-'))
 write(SCRATCH/'payload-path.txt',str(stage))
 components=[];build=js(R/'viewer/vendor/ocs/native-source/build.json');pins=js(R/'integrations/pins.json')
 for id,folder,pin,patch in [('ocs','native-source',build['studio'],R/'viewer/vendor/ocs/native-source/ocs.patch'),('document','document-source',build['document'],R/'viewer/vendor/ocs/native-source/document.patch')]:
  data=tree(R/'.studio-dev'/folder,pin['commit'],stage/'sources'/folder,patch);data['repository']=pin['repository'];components.append({'id':id,**data})
 for app,pin in pins.items():
  dest=stage/'sources'/app;data=tree(R/'.studio-dev'/app,pin['commit'],dest,R/'integrations/embedded'/f'{app}.patch');data['repository']=pin['url'];components.append({'id':app,**data})
  if app!='calc':write(dest/pin['appPath']/'src/ifcx-embedded-receiver.ts',(R/'integrations/embedded-receiver.ts').read_bytes())
  else:write(dest/'LICENSE',(R/'integrations/licenses/calc/LICENSE').read_bytes())
 for id,dest in [('ocs',stage/'sources/native-source'),('pile',stage/'sources/pile'),('reference',stage/'reference')]:
  vendor=SCRATCH/('vendor-'+id)
  if not vendor.exists():raise ValueError('Run cargo vendor first: '+id)
  shutil.copytree('\\\\?\\'+str(vendor.resolve()) if os.name=='nt' else vendor,dest/'cargo-vendor')
  config=dest/'.cargo/config.toml';before=config.read_text(encoding='utf-8') if config.exists() else ''
  extra=(SCRATCH/('config-'+id+'.toml')).read_text(encoding='utf-8-sig');extra=re.sub(r'(?m)^directory = "[^"]*"$', 'directory = "cargo-vendor"', extra)
  write(config,before+'\n'+extra)
  components.append({'id':'cargo-'+id,'packages':len(list(vendor.iterdir()))})
 data=tree(R/'.studio-dev/source-7z','521d2cf93f5964f4e77b01049e19f1b29305c454',stage/'sources/7z-wasm');components.append({'id':'7z-wasm',**data})
 src=R/'.studio-dev/source-7z/7z2409-src.tar.xz';extract(src,stage/'sources/7zip')
 components.append({'id':'7zip','url':'https://github.com/ip7z/7zip/releases/download/24.09/7z2409-src.tar.xz','sha256':sha(src.read_bytes())})
 # Preserve the versioned source archive and document upstream's broken download URL.
 write(stage/'sources/7z-wasm/7z2409-src.tar.xz',src.read_bytes())
 write(SCRATCH/'native-components.json',json.dumps(components))
 finish(stage,components)
def bind_components(stage,components,root=R):
 byid={c['id']:c for c in components};pins=js(root/'integrations/pins.json')
 for app,pin in pins.items():
  c=byid[app];runtime=js(root/'viewer/vendor/studios'/f'{app}.json');source=stage/'sources'/app
  patch=sha((root/'integrations/embedded'/f'{app}.patch').read_bytes());receiver=None if app=='calc' else sha((root/'integrations/embedded-receiver.ts').read_bytes())
  locks=[{'path':f['path'],'sha256':sha((source/f['path']).read_bytes())} for f in runtime['locks']]
  if not runtime['locks'] or c['commit']!=pin['commit'] or runtime['commit']!=pin['commit'] or runtime['patchSha256']!=patch or runtime['receiverSha256']!=receiver or locks!=runtime['locks']:raise ValueError('Source/runtime mismatch: '+app)
  c.update(patchSha256=patch,receiverSha256=receiver,locks=locks)
 build=js(root/'viewer/vendor/ocs/native-source/build.json');runtime=js(root/'viewer/vendor/ocs/manifest.json')['nativeImport']
 for id,key,patchname in [('ocs','studio','ocs'),('document','document','document')]:
  c=byid[id];patch=sha((root/'viewer/vendor/ocs/native-source'/f'{patchname}.patch').read_bytes())
  if c['commit']!=build[key]['commit'] or c['commit']!=runtime[key]['commit'] or patch!=build[key]['patchSha256'] or patch!=runtime[key]['patchSha256']:raise ValueError('OCS source/runtime mismatch: '+id)
  c['patchSha256']=patch
 lock=sha((stage/'sources/native-source/Cargo.lock').read_bytes().replace(b'\r\n',b'\n'))
 if lock!=build['lockfileSha256'] or lock!=runtime['lockfileSha256'] or lock!=sha((root/'viewer/vendor/ocs/native-source/Cargo.lock').read_bytes()):raise ValueError('OCS source lock mismatch')
 byid['ocs']['lockSha256']=lock
 return components
def finish(stage,components):
 components=bind_components(stage,components)
 n=npm_packages(stage);components.append({'id':'npm','packages':n})
 write(stage/'README.md',(R/'publication/SOURCE-DELIVERY.md').read_bytes())
 files=inventory(stage);write(stage/'SOURCE-MANIFEST.json',json.dumps({'version':1,'components':components,'files':files},indent=2)+'\n')
 output=SCRATCH/'native-source.tar.gz';pack(stage,output)
 # Parts are Git-sized transport files, reconstructed as one normal gzip download.
 directory=R/'publication/source-delivery';directory.mkdir(exist_ok=True)
 parts=[];archivehash=hashlib.sha256();size=0
 with output.open('rb') as f:
  for n,b in enumerate(iter(lambda:f.read(4*1024*1024),b'')):
   name=f'source.part{n:03}.gz';write(directory/name,b);parts.append({'path':name,'sha256':sha(b)});archivehash.update(b);size+=len(b)
 inputs=json.loads(subprocess.check_output([os.environ.get('NODE_EXE','node'),'--input-type=module','-e',"import {sourceInputPaths} from './viewer/scripts/source-delivery.mjs'; console.log(JSON.stringify(await sourceInputPaths(process.cwd())));"],cwd=R,text=True,encoding='utf-8'))
 manifest={'version':1,'archiveSha256':archivehash.hexdigest(),'archiveBytes':size,'parts':parts,'inputs':[{'path':p,'sha256':sha((R/p).read_bytes())} for p in inputs],'components':components,'verified':{'inventory':False,'cargoOffline':False,'nativeTrees':True,'npmIntegrity':True},'inventorySha256':sha((stage/'SOURCE-MANIFEST.json').read_bytes())}
 write(directory/'manifest.json',json.dumps(manifest,indent=2)+'\n');print('SOURCE_COLLECTED',size,len(parts),len(files),flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('command',choices=['collect']);args=p.parse_args();collect()
