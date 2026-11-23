import argparse,hashlib,json,subprocess,sys,time
from pathlib import Path
parser=argparse.ArgumentParser()
parser.add_argument("--binary",type=Path,required=True)
parser.add_argument("--restored",type=Path,required=True)
parser.add_argument("--updated",type=Path,required=True)
parser.add_argument("--output",type=Path,required=True)
args=parser.parse_args()
root=Path(".")
binary=args.binary.resolve()
runs=[]
for path in [root/"examples/reference-school.ifcx.zip",
             args.restored,args.updated]:
    started=time.perf_counter()
    result=subprocess.run([str(binary),"validate",str(path)],capture_output=True,text=True,check=True)
    assert "25 documents, 85622 nodes, 338715 links, 0 warnings" in result.stdout
    runs.append({"input":str(path).replace(chr(92),"/"),"stdout":result.stdout.strip(),
                 "elapsedMs":(time.perf_counter()-started)*1000})
output=args.output
output.parent.mkdir(parents=True,exist_ok=True)
output.write_text(json.dumps({
    "cliSha256":hashlib.sha256(binary.read_bytes()).hexdigest(),"runs":runs
},indent=2),encoding="utf8")
print(json.dumps(runs),flush=True)
