"""Read-only, bounded inspection of reachable Git blobs and packaged payloads.
Findings contain types, paths and hashes, never the matched credential/contact.
Use alongside a redacted Gitleaks history scan; this is not a proof of absence.
"""
import argparse, collections, gzip, hashlib, io, json, re, subprocess, tarfile, tempfile, zipfile
from pathlib import Path
KEYS = {
 "private-key": re.compile(rb"-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----[\r\n]+[A-Za-z0-9+/=\r\n]{48,}"),
 "github-token": re.compile(rb"\b(?:gh[pousr]_[A-Za-z0-9]{35,}|github_pat_[A-Za-z0-9_]{50,})\b"),
 "aws-access-id": re.compile(rb"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"),
}
EMAIL = re.compile(rb"\b[A-Za-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PART = re.compile(r"\.part[0-9]+\.gz$")
MAX_BYTES = 32 * 1024**3
def project_data(name):
 return any(p in name for p in ("crates/ifcx-reference/data/", "examples/reference-", "examples/archives/", "reference-school/"))
def suspicious_path(name):
 # Each archive member is a separate path; the display label uses ! separators.
 for member in name.split("!"):
  member=re.sub(r"^[0-9a-f]{40,64}:", "", member)
  parts=member.replace("\\","/").split("/")
  leaf=parts[-1].lower()
  if ".." in parts or member.startswith("/") or re.match(r"^[A-Za-z]:",member): return "unsafe-path"
  if ".git" in parts: return "git-metadata"
  if leaf in (".env",".env.local",".npmrc","id_rsa","id_ed25519") or leaf.endswith((".pfx",".p12")): return "private-config"
  if leaf.endswith((".pdf",".docx",".xlsx")): return "source-document"
  if leaf.endswith((".dwg",".ifc")) and not any(p in name for p in ("vendor/","tests/","fixtures/")): return "source-model"
 return None
class Git:
 def __init__(self):
  self.process=subprocess.Popen(["git","cat-file","--batch"],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
 def get(self,oid):
  p=self.process;p.stdin.write((oid+"\n").encode());p.stdin.flush()
  head=p.stdout.readline().decode().strip().split()
  if len(head)!=3 or head[1]!="blob": raise ValueError("Missing Git blob "+oid)
  data=p.stdout.read(int(head[2]));assert p.stdout.read(1)==b"\n"
  return data
 def close(self):
  self.process.stdin.close();self.process.wait()
class Inspector:
 def __init__(self,paths_only=False):
  self.paths_only=paths_only
  self.count=collections.Counter();self.findings=[];self.errors=[];self.seen=set();self.cache={}
 def record(self,kind,name,match=b""):
  fingerprint=hashlib.sha256(match).hexdigest() if match else None
  key=(kind,name,fingerprint)
  if key not in self.seen:
   self.seen.add(key);self.findings.append({"kind":kind,"path":name,"valueSha256":fingerprint})
 def text(self,name,stream):
  if self.paths_only:
   size=0
   while block:=stream.read(1024*1024):
    size+=len(block)
    if size>MAX_BYTES:raise ValueError("Payload expansion budget exceeded")
   self.count["pathOnlyPayloadBytes"]+=size
   return
  first=stream.read(8*1024**2)
  key=(hashlib.sha256(first).hexdigest(),project_data(name)) if len(first)<8*1024**2 else None
  if key in self.cache:
   self.count["cachedPayloadBytes"]+=len(first)
   self.count["cachedPayloads"]+=1
   for kind,fingerprint in self.cache[key]:
    row=(kind,name,fingerprint)
    if row not in self.seen:
     self.seen.add(row);self.findings.append({"kind":kind,"path":name,"valueSha256":fingerprint})
   return
  previous=b"";total=0;data=first;before=len(self.findings)
  while data:
   total+=len(data)
   if total>MAX_BYTES: raise ValueError("Payload expansion budget exceeded")
   block=previous+data
   for kind,rule in KEYS.items():
    for m in rule.finditer(block):self.record(kind,name,m.group())
   if project_data(name) and b"@" in block:
    for m in EMAIL.finditer(block):self.record("project-email",name,m.group())
   previous=block[-4096:];data=stream.read(1024*1024)
  self.count["inspectedPayloadBytes"]+=total
  if key is not None:self.cache[key]=[(x["kind"],x["valueSha256"]) for x in self.findings[before:]]
 def inspect(self,name,stream,depth=0):
  if depth>12: raise ValueError("Archive nesting budget exceeded: "+name)
  self.count["payloads"]+=1
  reason=suspicious_path(name)
  if reason:self.record(reason,name)
  if not hasattr(stream,"peek"):stream=io.BufferedReader(stream)
  head=stream.peek(512)[:512]
  if head.startswith(b"\x1f\x8b"):
   self.count["gzip"]+=1
   with gzip.GzipFile(fileobj=stream) as g:self.inspect(name+"!gzip",io.BufferedReader(g),depth+1)
  elif head.startswith(b"PK\x03\x04") or head.startswith(b"PK\x05\x06"):
   self.count["zip"]+=1
   with tempfile.SpooledTemporaryFile(max_size=8*1024**2) as seekable:
    total=0
    while True:
     data=stream.read(1024*1024)
     if not data:break
     total+=len(data)
     if total>MAX_BYTES:raise ValueError("ZIP budget exceeded")
     seekable.write(data)
    seekable.seek(0)
    with zipfile.ZipFile(seekable) as z:
     for info in z.infolist():
      if info.is_dir():continue
      if info.flag_bits&1:
       self.errors.append({"path":name+"!"+info.filename,"error":"Encrypted archive member"});continue
      if info.file_size>MAX_BYTES:raise ValueError("ZIP member budget exceeded")
      try:
       with z.open(info) as member:self.inspect(name+"!"+info.filename,member,depth+1)
      except Exception as e:self.errors.append({"path":name+"!"+info.filename,"error":str(e)})
  elif len(head)>=262 and head[257:262]==b"ustar":
   self.count["tar"]+=1;total=0
   with tarfile.open(fileobj=stream,mode="r|") as t:
    for m in t:
     if m.isdir():continue
     total+=m.size
     if total>MAX_BYTES:raise ValueError("TAR budget exceeded")
     if not m.isfile():
      self.record("archive-link",name+"!"+m.name);continue
     try:
      with t.extractfile(m) as member:self.inspect(name+"!"+m.name,member,depth+1)
     except Exception as e:self.errors.append({"path":name+"!"+m.name,"error":str(e)})
  else:self.text(name,stream)
def groups(value,label):
 if isinstance(value,dict):
  parts=value.get("parts")
  if isinstance(parts,list) and parts and all(isinstance(p,dict) and p.get("sha256") and p.get("path") for p in parts):
   yield label,value
  for key,child in value.items():
   if key!="parts":yield from groups(child,label+"/"+str(key))
 elif isinstance(value,list):
  for i,child in enumerate(value):yield from groups(child,label+"/"+str(i))
def main():
 parser=argparse.ArgumentParser();parser.add_argument("--output",type=Path,required=True);parser.add_argument("--paths-only",action="store_true");a=parser.parse_args()
 refs=subprocess.check_output(["git","for-each-ref","--format=%(refname) %(objectname)","refs/heads","refs/remotes","refs/tags"],text=True).splitlines()
 objects={}
 for line in subprocess.check_output(["git","rev-list","--objects","--all"],text=True).splitlines():
  oid,_,name=line.partition(" ");objects[oid]=name
 query=subprocess.check_output(["git","cat-file","--batch-check=%(objectname) %(objecttype) %(objectsize)"],input=("\n".join(objects)+"\n").encode()).decode().splitlines()
 blobs=[(p[0],objects[p[0]],int(p[2])) for line in query if (p:=line.split())[1]=="blob"]
 git=Git();scan=Inspector(paths_only=a.paths_only);parts={};manifests=[];archive_groups={};scan.count["gitBlobs"]=len(blobs)
 try:
  for oid,name,size in blobs:
   body=git.get(oid);scan.count["gitBlobBytes"]+=len(body)
   if PART.search(name):
    parts[hashlib.sha256(body).hexdigest()]=(oid,name);continue
   if name.endswith(".json") and len(body)<8*1024**2:
    try:
     doc=json.loads(body)
     for label,group in groups(doc,name):
      key=tuple(p["sha256"] for p in group["parts"])
      archive_groups.setdefault(key,{"manifest":label,"group":group,"oid":oid})
    except (ValueError,UnicodeDecodeError):pass
   try:scan.inspect(oid+":"+name,io.BufferedReader(io.BytesIO(body)))
   except Exception as e:scan.errors.append({"blob":oid,"path":name,"error":str(e)})
  used=set()
  for number,(hashes,entry) in enumerate(archive_groups.items(),1):
   print("Inspecting archive group",number,"of",len(archive_groups),entry["manifest"],flush=True)
   label=entry["oid"]+":"+entry["manifest"]
   try:
    with tempfile.TemporaryFile() as joined:
     combined=hashlib.sha256();length=0
     for fingerprint in hashes:
      oid,name=parts[fingerprint];body=git.get(oid);joined.write(body);combined.update(body);length+=len(body);used.add(fingerprint)
     expected=entry["group"].get("archiveSha256") or entry["group"].get("packedSha256")
     if expected and combined.hexdigest()!=expected:raise ValueError("Split archive checksum mismatch")
     joined.seek(0);scan.inspect(label,io.BufferedReader(joined))
     manifests.append({"manifest":entry["manifest"],"blob":entry["oid"],"parts":len(hashes),"bytes":length,"sha256":combined.hexdigest()})
   except Exception as e:scan.errors.append({"manifest":label,"error":str(e)})
  for fingerprint in parts.keys()-used:
   oid,name=parts[fingerprint]
   scan.errors.append({"blob":oid,"path":name,"error":"Split part not covered by a reachable manifest"})
 finally:git.close()
 report={"mode":"paths-only" if a.paths_only else "full","scope":"All objects reachable from local and fetched refs; frozen refs listed below. No reflogs/unreachable objects or server-only attachments.","refs":refs,"head":subprocess.check_output(["git","rev-parse","HEAD"],text=True).strip(),"counts":dict(scan.count),"splitArchives":manifests,"findings":scan.findings,"errors":scan.errors,"limits":{"maxPayloadOrArchiveBytes":MAX_BYTES,"maxArchiveNesting":12,"imageOCR":False,"secretPatterns":list(KEYS),"projectPrivacyPatterns":["email"],"note":"Pattern scan is not a guarantee of no confidential content; third-party fixtures require classification."}}
 a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(report,indent=2),encoding="utf8")
 print(json.dumps({"counts":report["counts"],"splitArchives":len(manifests),"findings":len(scan.findings),"errors":len(scan.errors)}),flush=True)
 if scan.errors:raise SystemExit(2)
if __name__=="__main__":main()
