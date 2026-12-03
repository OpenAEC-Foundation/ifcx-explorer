
import importlib.util
from pathlib import Path
import unittest
spec=importlib.util.spec_from_file_location("source_release",Path(__file__).with_name("source-release.py"))
source=importlib.util.module_from_spec(spec);spec.loader.exec_module(source)
class ExplorerLicenseDeliveryTests(unittest.TestCase):
 def test_original_code_licenses_are_in_the_corresponding_source_selection(self):
  for name in ("LICENSE","LICENSE-MIT","LICENSE-LGPL-3.0","COPYING-GPL-3.0"):
   with self.subTest(name=name):self.assertTrue(source.reference_source(name))
 def test_private_configuration_is_not_selected(self):
  for name in (".env",".env.local",".git/config",".studio-dev/source.tar.gz"):
   with self.subTest(name=name):self.assertFalse(source.reference_source(name))
if __name__=="__main__":unittest.main()
