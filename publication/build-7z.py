"""Build the browser ES module with the exact upstream env-file values (no shell eval)."""
import os,pathlib,subprocess
root=pathlib.Path(__file__).resolve().parent
env=dict(os.environ)
for line in (root/'build-es6.env').read_text(encoding='utf-8').splitlines():
 if not line.strip() or line.startswith('#'):continue
 key,sep,value=line.partition('=')
 if not sep or key not in ('ST_MODE','LDFLAGS_EMCC'):raise ValueError('Unexpected upstream build variable')
 env[key]=value
subprocess.run(['bash','-e','build_in_docker.sh'],cwd=root,env=env,check=True)
(root/'7zz.js').replace(root/'7zz.es6.js')
