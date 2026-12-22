import importlib.util,io,pathlib,tarfile,tempfile,unittest,runpy
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('source_release',pathlib.Path(__file__).with_name('source-release.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class SourceSafetyTests(unittest.TestCase):
 def test_private_and_escaping_paths(self):
  for name in ['../outside','a/../outside','/absolute','a\\b','C:/secret','.git/config','a/.env.local','a//b']:
   with self.subTest(name=name),self.assertRaises(ValueError):m.safe(name)
 def test_safe_source_name(self):self.assertEqual(str(m.safe('reference/.cargo/config.toml')),'reference/.cargo/config.toml')
 def test_duplicate_and_symlink_members_rejected_before_escape(self):
  for kind in ['duplicate','symlink']:
   with tempfile.TemporaryDirectory(prefix='ifcx-source-unit-') as tmp:
    root=pathlib.Path(tmp);archive=root/'test.tar.gz'
    with tarfile.open(archive,'w:gz') as t:
     for n in range(2):
      i=tarfile.TarInfo('source.txt');i.size=1
      if kind=='symlink':i.type=tarfile.SYMTYPE;i.linkname='../outside';i.size=0
      t.addfile(i,io.BytesIO(b'x'))
    with self.assertRaises(ValueError):m.unpack(archive,root/'out')
 def test_streaming_package_preserves_scripts_replaces_snapshots_and_hashes_actual_bytes(self):
  with tempfile.TemporaryDirectory(prefix='ifcx-source-mode-') as tmp:
   root=pathlib.Path(tmp);native=root/'native.tar.gz';archive=root/'out.tar.gz'
   with tarfile.open(native,'w:gz') as t:
    for name,data in [('build',b'#!/bin/sh\r\necho ok\r\n'),('README.md',b'old'),('file.rs',b'source')]:
     i=tarfile.TarInfo(name);i.size=len(data);i.mode=0o666;t.addfile(i,io.BytesIO(data))
   m.stream_source(native,archive,{'README.md':b'new'}, {'build'},{'version':1})
   with tarfile.open(archive) as t:
    self.assertEqual(t.getmember('build').mode & 0o111,0o111);self.assertEqual(t.extractfile('build').read(),b'#!/bin/sh\necho ok\n');self.assertEqual(t.extractfile('README.md').read(),b'new');self.assertEqual(t.getnames().count('README.md'),1)
   records=m.unpack(archive,root/'out');self.assertEqual(records,m.load(root/'out/SOURCE-MANIFEST.json')['files'])
 def test_vendored_source_follows_a_moved_repository_but_never_another_revision(self):
  old,new,other='a'*40,'https://example.org/new.git','b'*40
  config=f'[source.crates-io]\nreplace-with = "vendored-sources"\n\n[source."git+https://example.org/old.git?rev={old}"]\ngit = "https://example.org/old.git"\nrev = "{old}"\nreplace-with = "vendored-sources"\n'
  lock=lambda rev:f'[[package]]\nname = "core"\nsource = "git+{new}?rev={rev}#{rev}"\n'
  moved=config.replace('https://example.org/old.git',new)
  self.assertEqual(m.follow_lock(config,lock(old)),moved);self.assertEqual(m.follow_lock(moved,lock(old)),moved)
  with self.assertRaisesRegex(ValueError,'Vendored source missing'):m.follow_lock(config,lock(other))
  with tempfile.TemporaryDirectory(prefix='ifcx-source-moved-') as tmp:
   root=pathlib.Path(tmp);native=root/'native.tar.gz';archive=root/'out.tar.gz';name='reference/.cargo/config.toml'
   with tarfile.open(native,'w:gz') as t:
    i=tarfile.TarInfo(name);i.size=len(config);t.addfile(i,io.BytesIO(config.encode()))
   m.stream_source(native,archive,{},set(),{'version':1},{name:lambda c:m.follow_lock(c,lock(old))})
   records=m.unpack(archive,root/'out');self.assertEqual(records,m.load(root/'out/SOURCE-MANIFEST.json')['files']);self.assertEqual((root/'out'/name).read_text(),moved)
 def test_7z_build_reads_upstream_environment_without_shell_evaluation(self):
  with tempfile.TemporaryDirectory(prefix='ifcx-7z-build-') as tmp:
   root=pathlib.Path(tmp);helper=root/'build-source.py';helper.write_bytes(pathlib.Path(__file__).with_name('build-7z.py').read_bytes());flags='-O2 -s "EXPORTED_RUNTIME_METHODS=[\'FS\',\'callMain\']" -s EXPORT_ES6=1';(root/'build-es6.env').write_text('ST_MODE=1\nLDFLAGS_EMCC='+flags+'\n');(root/'7zz.js').write_text('rebuilt module')
   with patch('subprocess.run') as run:runpy.run_path(str(helper));self.assertEqual(run.call_args.kwargs['env']['ST_MODE'],'1');self.assertEqual(run.call_args.kwargs['env']['LDFLAGS_EMCC'],flags)
   self.assertEqual((root/'7zz.es6.js').read_text(),'rebuilt module')
 def test_snapshot_excludes_original_archives_and_prebuilt_runtime(self):
  self.assertFalse(m.reference_source('examples/archives/full-source-drawings/reference-school.ifcx.zip'))
  self.assertFalse(m.reference_source('viewer/vendor/ocs/document/browser_bg.wasm.part000.gz'))
  self.assertFalse(m.reference_source('publication/source-delivery/source.part000.gz'))
  self.assertTrue(m.reference_source('viewer/src/building.ts'))
  self.assertTrue(m.reference_source('viewer/vite.config.ts'))
  self.assertTrue(m.reference_source('examples/reference-school.ifcx.zip'))
if __name__=='__main__':unittest.main()
