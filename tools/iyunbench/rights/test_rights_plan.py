import copy,json,tempfile,unittest,zipfile
from pathlib import Path
import rights_plan as p
import os
ROOT=Path(os.environ.get('IYUN_PRIVATE_DATA',Path(__file__).resolve().parent.parent/'private-data'))
class TestRightsPlan(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  with zipfile.ZipFile(ROOT/'input/IyunBench-V9-Review-Engine-and-Manifests.zip') as z:cls.manifest=json.loads(z.read('iyunbench-v9/reports/full-library-private-manifest.json'))
  with zipfile.ZipFile(ROOT/'input/IyunBench-Leviathan-88-Edition-Local-Semantic-Index.zip') as z:cls.prior=json.loads(z.read('catalog-source-scope-report.json'))
  cls.report=p.build(cls.manifest,cls.prior)
 def test_accounting(self):
  r=self.report
  self.assertEqual(r['newCandidates']+len(r['excluded']),2301)
  self.assertEqual(r['existingExactEditionCount'],88)
  self.assertEqual(r['newCandidates'],232)
 def test_no_new_scope_activation(self):
  self.assertEqual(self.report['newCleared'],0)
  for x in self.report['candidates']:
   for k in ('currentByteVerified','localInferenceAllowed','goldApproved','rankable','trainingAllowed','publicationAllowed','remoteTransferAllowed'):
    self.assertIs(x[k],False)
 def test_license_eligibility(self):
  for x in self.report['candidates']:self.assertIn(x['license'],['Public Domain','CC0','CC-BY'])
 def test_current_publisher_HE_Guggenheimer_not_assumed(self):
  self.assertEqual(self.report['exclusionCounts']['Guggenheimer_Hebrew_license_separate_current_listing_not_confirmed'],37)
  self.assertEqual(sum(x['evidenceClass'].startswith('Guggenheimer') for x in self.report['candidates']),39)
 def test_Rashi_Tosafot_Sukkah_stay_held(self):
  e=[x for x in self.report['excluded'] if x['title'] in ('Rashi on Sukkah','Tosafot on Sukkah')]
  self.assertEqual(len(e),4);self.assertEqual(set(x['reason'] for x in e),{'status_pending'})
 def test_exact_catalog_is_version_specific(self):
  a=next(x for x in self.manifest['entries'] if x['title']=='Melekhet Shelomoh on Mishnah Arakhin')
  a=copy.deepcopy(a);a['edition']='Vilna Edition'
  self.assertIsNone(p.classification(a)[0])
 def test_origin_mismatch(self):
  a=next(x for x in self.manifest['entries'] if x['title']=='Melekhet Shelomoh on Mishnah Arakhin')
  a=copy.deepcopy(a);a['originDiscrepancy']=True
  self.assertEqual(p.classification(a)[1],'origin_discrepancy_or_unknown')
 def test_digest_invalid(self):
  a=next(x for x in self.manifest['entries'] if x['title']=='Melekhet Shelomoh on Mishnah Arakhin')
  a=copy.deepcopy(a);a['sha256']='fake'
  self.assertEqual(p.classification(a)[1],'invalid_staged_pin')
 def test_license_mismatch(self):
  a=next(x for x in self.manifest['entries'] if x['title']=='Melekhet Shelomoh on Mishnah Arakhin')
  a=copy.deepcopy(a);a['license']='CC-BY'
  self.assertEqual(p.classification(a)[1],'license_metadata_disagreement')
 def test_original_source_manifest_not_mutated(self):
  self.assertEqual(self.manifest['approvedSources'],0)
  self.assertTrue(all(x.get('authorizedForBenchmark') is False for x in self.manifest['entries']))
 def fake(self):
  x={'title':'synthetic test','edition':'synthetic edition','side':'english','license':'CC0','sourceOrigin':'https://example.test','segments':1}
  j={'title':x['title'],'versionTitle':x['edition'],'language':'en','license':x['license'],'versionSource':x['sourceOrigin'],'text':['synthetic fixture',' ']}
  b=json.dumps(j).encode();x.update({'bytes':len(b),'sha256':p.sha(b),'packet':p.sha(b)+'.json'})
  return x,b
 def test_verified_individual_still_not_scope_activation(self):
  x,b=self.fake()
  with tempfile.TemporaryDirectory() as d:
   f=Path(d)/x['packet'];f.write_bytes(b);r=p.verify_individual(x,f)
   self.assertTrue(r['byteVerified']);self.assertFalse(r['localInferenceAllowed'])
 def test_modified_bytes_same_length_fail(self):
  x,b=self.fake()
  with tempfile.TemporaryDirectory() as d:
   f=Path(d)/x['packet'];f.write_bytes(b.replace(b'fixture',b'changed'))
   with self.assertRaisesRegex(ValueError,'sha mismatch'):p.verify_individual(x,f)
 def test_edition_mismatch_fails_even_if_digest_matches(self):
  x,b=self.fake();x['edition']='different edition'
  with tempfile.TemporaryDirectory() as d:
   f=Path(d)/x['packet'];f.write_bytes(b)
   with self.assertRaisesRegex(ValueError,'identity mismatch'):p.verify_individual(x,f)
 def test_symlink_rejected(self):
  x,b=self.fake()
  with tempfile.TemporaryDirectory() as d:
   real=Path(d)/'real.json';real.write_bytes(b);f=Path(d)/x['packet'];f.symlink_to(real)
   with self.assertRaisesRegex(ValueError,'not an individual regular input'):p.verify_individual(x,f)
 def test_unexpected_segment_count(self):
  x,b=self.fake();x['segments']=2
  with tempfile.TemporaryDirectory() as d:
   f=Path(d)/x['packet'];f.write_bytes(b)
   with self.assertRaisesRegex(ValueError,'segment count mismatch'):p.verify_individual(x,f)
if __name__=='__main__':unittest.main()
