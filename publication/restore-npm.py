"""Restore the supplied, integrity-checked npm tarballs into a chosen npm cache."""
import argparse,base64,concurrent.futures,os,hashlib,json,pathlib,shutil,subprocess
p=argparse.ArgumentParser();p.add_argument('source_root',type=pathlib.Path);p.add_argument('cache',type=pathlib.Path);args=p.parse_args()
root=args.source_root.resolve();cache=args.cache.resolve();npm=shutil.which('npm.cmd') or shutil.which('npm')
if not npm:raise SystemExit('npm is required')
node=shutil.which('node')
cli=pathlib.Path(npm).parent/'node_modules/npm/bin/npm-cli.js'
command=[node,str(cli)] if node and cli.is_file() else [npm]
if os.name=='nt' and not cli.is_file():raise SystemExit('Cannot locate npm-cli.js beside npm; add the Node installation directory to PATH')
records=json.loads((root/'npm/index.json').read_text(encoding='utf-8'))
def restore(record):
 name=record['path'];f=(root/name).resolve()
 if not f.is_relative_to(root/'npm') or f.suffix!='.tgz':raise ValueError('Unsafe npm archive')
 b=f.read_bytes()
 if hashlib.sha256(b).hexdigest()!=record['sha256']:raise ValueError('npm checksum '+name)
 subprocess.run(command+['cache','add',str(f),'--cache',str(cache),'--ignore-scripts','--no-audit','--no-fund'],check=True,stdout=subprocess.DEVNULL)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(restore,records))
print('Restored',len(records),'locked npm archives into',cache)
