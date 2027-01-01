import unittest, sqlite3, tempfile, pathlib, json
from unittest.mock import patch
import stage_full as s
class TestStage(unittest.TestCase):
 def setUp(self):
    self.row={'titleKey':'fixture-title','title':'Fictional','side':'hebrew','edition':'Fixture','licenseHint':'CC-BY','catalogSource':'https://example.test/source','jsonCandidateUrl':'https://storage.googleapis.com/sefaria-export/json/fixture/edition.json','genre':'Fiction'}
    self.rows={('fixture-title','hebrew'):self.row}
    self.body={'title':'Fictional','language':'he','versionTitle':'Fixture','license':'CC-BY','versionSource':'https://example.test/source','text':[['fictional text','']]}
 def payload(self,**kw):return json.dumps({**self.body,**kw}).encode()
 def test_meta(self):
    rows,*_=s.validate_plan();self.assertEqual(len(rows),2301);self.assertTrue(all(not r['authorizedForBenchmark'] for r in rows.values()))
 def test_exact_payload(self):
    x=s.verify_payload(self.payload(),self.row);self.assertEqual(x['segments'],1);self.assertFalse(x['authorizedForBenchmark']);self.assertFalse(x['originDiscrepancy'])
 def test_reject_nc_and_unknown(self):
    for x in ('CC-BY-NC','Unknown',''):
      with self.assertRaises(ValueError):s.verify_payload(self.payload(license=x),self.row)
 def test_bad_identity(self):
    for v in ({'title':'Other'},{'language':'en'},{'versionTitle':'Default'}):
      with self.assertRaises(ValueError):s.verify_payload(self.payload(**v),self.row)
 def test_bad_top_level_and_shape(self):
    for x in (b'[]',b'null',self.payload(text=[{}]),self.payload(text=[' '])):
      with self.assertRaises(ValueError):s.verify_payload(x,self.row)
 def test_origin_difference_flag(self):
    self.assertTrue(s.verify_payload(self.payload(versionSource='https://example.test/new'),self.row)['originDiscrepancy'])
 def test_ledger_mutation_denied(self):
    db=sqlite3.connect(':memory:');s.db_init(db,self.rows,'p')
    m={**self.row,'jsonCandidateUrl':'https://example.invalid/bad'}
    db.execute('UPDATE candidates SET item=?',(s.canonical(m).decode(),));db.commit()
    with self.assertRaises(ValueError):s.db_init(db,self.rows,'p')
 def test_latched_stop(self):
    db=sqlite3.connect(':memory:');s.db_init(db,self.rows,'p');db.execute("INSERT INTO meta VALUES('stopReason','permission_or_rate_limit')")
    self.assertEqual(s.summary(db,self.rows,'p')['stopReason'],'permission_or_rate_limit')
 def test_unsafe_url_blocked_before_network(self):
    with self.assertRaises(ValueError):s.fetch({**self.row,'jsonCandidateUrl':'https://example.invalid/no'},100)
 def test_physical_orphan_and_cap(self):
    with tempfile.TemporaryDirectory() as tmp:
      p=pathlib.Path(tmp);db=sqlite3.connect(':memory:');s.db_init(db,self.rows,'p')
      with patch.object(s,'PACKETS',p):
       self.assertEqual(s.verify_storage(db,self.rows,1000),0)
       (p/'orphan.tmp').write_text('fiction')
       with self.assertRaises(ValueError):s.verify_storage(db,self.rows,1000)
       (p/'orphan.tmp').unlink()
       b=self.payload();r=s.verify_payload(b,self.row);r['packet']=r['sha256']+'.json';(p/r['packet']).write_bytes(b)
       s.result_store(db,json.dumps(('fixture-title','hebrew')),'staged_unapproved',r)
       self.assertEqual(s.verify_storage(db,self.rows,1000),len(b))
       with self.assertRaises(ValueError):s.verify_storage(db,self.rows,1)
 def test_stored_result_tampering_rejected(self):
    with tempfile.TemporaryDirectory() as tmp:
      p=pathlib.Path(tmp);db=sqlite3.connect(':memory:');s.db_init(db,self.rows,'p')
      with patch.object(s,'PACKETS',p):
       b=self.payload();r=s.verify_payload(b,self.row);r['packet']=r['sha256']+'.json';(p/r['packet']).write_bytes(b)
       s.result_store(db,json.dumps(('fixture-title','hebrew')),'staged_unapproved',{**r,'segments':500000,'authorizedForBenchmark':True})
       with self.assertRaises(ValueError):s.verify_storage(db,self.rows,1000)
if __name__=='__main__':unittest.main(verbosity=2)
