"""Build/verify the public, relocatable source download from checked native parts."""
import argparse,re,gzip,hashlib,io,json,os,pathlib,shutil,subprocess,tarfile,tempfile
R=pathlib.Path(__file__).resolve().parents[1]
def sha(b):return hashlib.sha256(b).hexdigest()
def load(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def safe(name):
 p=pathlib.PurePosixPath(name)
 if not name or '\\' in name or ':' in name or p.is_absolute() or any(v in ('','..','.') for v in name.split('/')):raise ValueError('Unsafe source path '+name)
 if any(v in ('.git','.env','.env.local','.npmrc') for v in p.parts):raise ValueError('Private source path '+name)
 return p

def unpack(archive,dest):
 seen=set();records=[]
 with tarfile.open(archive,mode='r|gz') as t:
  for m in t:
   safe(m.name)
   if not m.isfile() or m.name.lower() in seen:raise ValueError('Source links, directories or duplicates are not allowed: '+m.name)
   seen.add(m.name.lower());p=dest/pathlib.Path(m.name);p.parent.mkdir(parents=True,exist_ok=True)
   with t.extractfile(m) as f,p.open('wb') as out:
    digest=hashlib.sha256();size=0
    for chunk in iter(lambda:f.read(1024*1024),b''):out.write(chunk);digest.update(chunk);size+=len(chunk)
   if size!=m.size:raise ValueError('Incomplete source member '+m.name)
   if m.name!='SOURCE-MANIFEST.json':records.append({'path':m.name,'bytes':size,'sha256':digest.hexdigest()})
   os.chmod(p,m.mode & 0o777)
 return sorted(records,key=lambda f:f['path'])

def reference_source(name):
 # Checked source and curated public example; no compatibility runtime, private originals, archive, caches or recursive source chunks.
 prefixes=('crates/','vendor/','viewer/src/','viewer/scripts/','viewer/tests/','viewer/vendor/','viewer/public/blueprint/','integrations/','tools/','licenses/','publication/','docs/reference/')
 exact=('Cargo.toml','Cargo.lock','README.md','LICENSE','LICENSE-MIT','LICENSE-LGPL-3.0','COPYING-GPL-3.0','THIRD_PARTY_NOTICES.md','AGENTS.md','.gitignore','.gitattributes','viewer/package.json','viewer/pnpm-lock.yaml','compat/inspector-wasm/Cargo.toml','compat/inspector-wasm/Cargo.lock','compat/inspector-wasm/src/lib.rs','viewer/beatrix.html','viewer/index.html','viewer/inspect.html','viewer/tsconfig.json','viewer/vite.config.ts','examples/reference-school.ifcx.zip','examples/beatrix/begane-grond.ifccad','examples/beatrix/projectie.ifcx','examples/beatrix/openaec.ifcx')
 return (name in exact or name.startswith(prefixes)) and not name.startswith(('publication/source-delivery/','viewer/vendor/ocs/document/')) and not (name.startswith('viewer/vendor/') and name.endswith(('.gz','.wasm','.png','.woff','.woff2','.ttf')))

def follow_lock(config,lock):
 """Name each vendored Git source by the address in the lockfile. A repository that only moved keeps its
 revision, so the archive still holds the same source; a revision it does not hold is refused."""
 for url,rev in sorted(set(re.findall(r'^source = "git\+([^"?#]+)\?rev=([0-9a-f]{40})#',lock,re.MULTILINE))):
  config,found=re.subn(r'(?m)^\[source\."git\+[^"?]+\?rev='+rev+r'"\]\ngit = "[^"]+"$',lambda _:f'[source."git+{url}?rev={rev}"]\ngit = "{url}"',config)
  if found!=1:raise ValueError(f'Vendored source missing: {url} {rev}')
 return config

class HashReader:
 def __init__(self,prefix,source):self.prefix=prefix;self.source=source;self.digest=hashlib.sha256();self.count=0
 def read(self,size=-1):
  if size<0:b=self.prefix+self.source.read();self.prefix=b''
  else:
   head=self.prefix[:size];self.prefix=self.prefix[size:];b=head+self.source.read(size-len(head))
  self.digest.update(b);self.count+=len(b);return b

def stream_source(native,output,snapshots,normalize,metadata,rewrite={}):
 records=[];seen=set()
 with output.open('wb') as f,gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0,compresslevel=6) as gz,tarfile.open(fileobj=gz,mode='w|') as out:
  def add(name,reader,size,mode=0o644):
   safe(name)
   if name.lower() in seen:raise ValueError('Duplicate source output '+name)
   seen.add(name.lower());i=tarfile.TarInfo(name);i.size=size;i.mode=mode;i.mtime=0
   out.addfile(i,reader)
  with tarfile.open(native,mode='r|gz') as archive:
   for member in archive:
    safe(member.name)
    if not member.isfile():raise ValueError('Source link or directory '+member.name)
    if member.name=='SOURCE-MANIFEST.json' or member.name in snapshots:continue
    source=archive.extractfile(member);prefix=source.read(2);mode=0o755 if prefix==b'#!' or member.mode & 0o111 else 0o644
    if member.name in normalize or member.name in rewrite:
     data=(prefix+source.read()).replace(b'\r\n',b'\n')
     if member.name in rewrite:data=rewrite[member.name](data.decode()).encode()
     add(member.name,io.BytesIO(data),len(data),mode);digest=sha(data);size=len(data)
    else:
     reader=HashReader(prefix,source);add(member.name,reader,member.size,mode);digest=reader.digest.hexdigest();size=reader.count
     if size!=member.size:raise ValueError('Incomplete source '+member.name)
    records.append({'path':member.name,'bytes':size,'sha256':digest})
  for name,data in sorted(snapshots.items()):
   executable=data.startswith(b'#!')
   if executable:data=data.replace(b'\r\n',b'\n')
   add(name,io.BytesIO(data),len(data),0o755 if executable else 0o644);records.append({'path':name,'bytes':len(data),'sha256':sha(data)})
  metadata={**metadata,'files':sorted(records,key=lambda f:f['path'])};data=(json.dumps(metadata,indent=2)+'\n').encode();add('SOURCE-MANIFEST.json',io.BytesIO(data),len(data))
 return metadata

def build():
 release=R/'viewer/release';release.mkdir(exist_ok=True)
 m=load(R/'publication/source-delivery/manifest.json');native=release/'native-source.tmp.gz';h=hashlib.sha256()
 with native.open('wb') as out:
  for part in m['parts']:
   if '/' in part['path'] or '\\' in part['path']:raise ValueError('Invalid part')
   b=(R/'publication/source-delivery'/part['path']).read_bytes()
   if sha(b)!=part['sha256']:raise ValueError('Source part checksum')
   h.update(b);out.write(b)
 if h.hexdigest()!=m['archiveSha256']:raise ValueError('Source archive checksum')
 listed=subprocess.check_output(['git','ls-files','--cached','--others','--exclude-standard','-z'],cwd=R).decode().split('\0');snapshots={}
 for name in sorted(set(n for n in listed if n and reference_source(n))):
  safe(name);src=R/name
  if src.is_symlink() or not src.is_file():raise ValueError('Invalid reference source '+name)
  snapshots['reference/'+name]=src.read_bytes()
 snapshots['README.md']=(R/'publication/SOURCE-DELIVERY.md').read_bytes()
 normalize=set();patches=[('native-source','viewer/vendor/ocs/native-source/ocs.patch'),('document-source','viewer/vendor/ocs/native-source/document.patch')]+[(app,f'integrations/embedded/{app}.patch') for app in ['calc','planner','pile']]
 for folder,patchname in patches:
  for match in re.finditer(r'^\+\+\+ b/(.+)$',(R/patchname).read_text(encoding='utf-8'),re.MULTILINE):normalize.add('sources/'+folder+'/'+match.group(1))
 metadata={'version':1,'components':m['components'],'referenceCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=R,text=True,encoding='utf-8').strip(),'nativeArchiveSha256':m['archiveSha256']}
 output=release/'ifcx-source.tar.gz'
 lock=(R/'Cargo.lock').read_text(encoding='utf-8')
 try:result=stream_source(native,output,snapshots,normalize,metadata,{'reference/.cargo/config.toml':lambda config:follow_lock(config,lock)})
 finally:native.unlink()
 b=output.read_bytes();report={'path':'legal/ifcx-source.tar.gz','bytes':len(b),'sha256':sha(b),'files':len(result['files'])}
 (release/'source-report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8',newline='\n');print(json.dumps(report),flush=True)

def verify(archive,target):
 actual=unpack(archive,target);m=load(target/'SOURCE-MANIFEST.json')
 if actual!=m['files']:raise ValueError('Source inventory mismatch')
 for required in ['viewer/vite.config.ts','viewer/scripts/prepare-reference.mjs','viewer/src/prepared-reference.ts']:
  if not (target/'reference'/required).is_file():raise ValueError('Missing prepared startup source '+required)
 import importlib.util
 spec=importlib.util.spec_from_file_location('source_collector',R/'publication/build-source-bundle.py');collector=importlib.util.module_from_spec(spec);spec.loader.exec_module(collector)
 components=json.loads(json.dumps(m['components']));collector.bind_components(target,components,root=target/'reference')
 if components!=m['components']:raise ValueError('Unrecorded source/runtime binding')
 results=[]
 for source in ['sources/native-source','sources/pile','reference']:
  command=['cargo','metadata','--locked','--offline','--filter-platform','wasm32-unknown-unknown','--format-version','1']
  env={**os.environ,'CARGO_HOME':str(target/'empty-cargo-home'),'CARGO_NET_OFFLINE':'true'}
  metadata=json.loads(subprocess.check_output(command,cwd=target/source,env=env,text=True,encoding='utf-8'))
  results.append({'source':source,'packages':len(metadata['packages'])})
 report={'sourceArchiveSha256':sha(archive.read_bytes()),'inventoryVerified':True,'cargoOffline':results,'files':len(actual),'nativeArchiveSha256':m['nativeArchiveSha256']}
 (R/'viewer/release/source-verification.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8',newline='\n');print(json.dumps(report),flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('command',choices=['build','verify']);p.add_argument('--target');args=p.parse_args()
 if args.command=='build':build()
 else:
  target=pathlib.Path(args.target) if args.target else pathlib.Path(tempfile.mkdtemp(prefix='ifcx-src-verify-'))
  if args.target and target.exists():raise ValueError('Verification target must be fresh')
  target.mkdir(parents=True,exist_ok=True);print('Verifying extracted source at '+str(target),flush=True);verify(R/'viewer/release/ifcx-source.tar.gz',target)
