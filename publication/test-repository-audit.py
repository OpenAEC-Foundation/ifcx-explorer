
import importlib.util, io, gzip, json, tarfile, zipfile, unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location("audit",Path(__file__).with_name("audit-repository.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class AuditTests(unittest.TestCase):
 def inspect(self,data):
  s=m.Inspector();s.inspect("examples/reference-school.ifcx.zip",io.BufferedReader(io.BytesIO(data)));return s
 def test_plain_data_contact_is_hashed(self):
  s=self.inspect(b'{"email":"person@example.invalid"}')
  self.assertEqual(s.findings[0]["kind"],"project-email")
  self.assertNotIn("person@",json.dumps(s.findings))
 def test_gzip_content_is_read(self):
  self.assertEqual(self.inspect(gzip.compress(b'person@example.invalid')).findings[0]["kind"],"project-email")
 def test_zip_content_is_read(self):
  f=io.BytesIO()
  with zipfile.ZipFile(f,"w") as z:z.writestr("data.ifcx",'{"email":"person@example.invalid"}')
  self.assertEqual(self.inspect(f.getvalue()).findings[0]["kind"],"project-email")
 def test_source_tar_member_paths_are_inspected(self):
  f=io.BytesIO()
  with tarfile.open(fileobj=f,mode="w:gz") as t:
   i=tarfile.TarInfo("sources/app/.env.local");i.size=1;t.addfile(i,io.BytesIO(b"x"))
  self.assertTrue(any(x["kind"]=="private-config" for x in self.inspect(f.getvalue()).findings))
 def test_archive_depth_is_bounded(self):
  data=b"x"
  for _ in range(14):data=gzip.compress(data)
  with self.assertRaisesRegex(ValueError,"nesting"):self.inspect(data)
 def test_credential_match_is_redacted(self):
  s=self.inspect(("ghp_"+"x"*36).encode())
  self.assertEqual(s.findings[0]["kind"],"github-token")
  self.assertNotIn("ghp_",json.dumps(s.findings))
 def test_split_group_is_found(self):
  d={"x":[{"parts":[{"path":"a","sha256":"abc"}]}]}
  self.assertEqual(len(list(m.groups(d,"manifest"))),1)
 def test_cached_matches_retain_each_source_path(self):
  scan=m.Inspector()
  for name in ("examples/reference-one.ifcx","examples/reference-two.ifcx"):
   scan.inspect(name,io.BufferedReader(io.BytesIO(b"person@example.invalid")))
  self.assertEqual(len(scan.findings),2)
  self.assertEqual(scan.count["cachedPayloads"],1)
 def test_changed_bytes_are_not_hidden_by_cache(self):
  scan=m.Inspector()
  scan.inspect("examples/reference-one.ifcx",io.BufferedReader(io.BytesIO(b"no contact")))
  scan.inspect("examples/reference-two.ifcx",io.BufferedReader(io.BytesIO(b"person@example.invalid")))
  self.assertEqual(len(scan.findings),1)
 def test_corrupt_nested_member_does_not_skip_other_members(self):
  f=io.BytesIO()
  with zipfile.ZipFile(f,"w") as z:
   z.writestr("broken.gz",b"\x1f\x8bnot-a-gzip")
   z.writestr("data.ifcx",b"person@example.invalid")
  scan=self.inspect(f.getvalue())
  self.assertEqual(len(scan.errors),1)
  self.assertTrue(any(x["kind"]=="project-email" for x in scan.findings))
 def test_root_archive_config_paths_are_detected(self):
  f=io.BytesIO()
  with zipfile.ZipFile(f,"w") as z:
   z.writestr(".env",b"ordinary fixture data")
   z.writestr(".git/config",b"ordinary fixture data")
  scan=self.inspect(f.getvalue())
  self.assertTrue(any(x["kind"]=="private-config" for x in scan.findings))
  self.assertTrue(any(x["kind"]=="git-metadata" for x in scan.findings))
if __name__=="__main__":unittest.main()
