import hashlib,json,pathlib,sqlite3,tempfile,unittest
from unittest.mock import patch
import portable_context_search as s
class VerifyTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.root=pathlib.Path(self.tmp.name)
  self.v9=self.root/'iyunbench-v9/private-full-corpus';self.v9.mkdir(parents=True);a=self.root/'iyunbench-v8/reports';a.mkdir(parents=True);self.alt=a/'private-bavli-ledger.json';self.alt.write_text('{"rows":[]}')
  self.raw={'title':'fiction','versionTitle':'test','language':'he','license':'SYNTHETIC','versionSource':None,'text':[['שָׁלוֹם']]};r=json.dumps(self.raw).encode();self.h=s.sha(r);(self.v9/(self.h+'.json')).write_bytes(r)
  self.manifest=self.root/'manifest.json';self.manifest.write_text(json.dumps({'approvedGold':0,'approvedSources':0,'entries':[dict(status='staged_unapproved',sha256=self.h,title='fiction',edition='test',license='SYNTHETIC')]}))
  self.p=patch.multiple(s,V9_MANIFEST_PIN=s.sha(self.manifest.read_bytes()),ALT_LEDGER_PIN=s.sha(self.alt.read_bytes()));self.p.start()
  self.dbpath=self.root/'test.sqlite';d=sqlite3.connect(self.dbpath);d.executescript('create table source_files(hash,title,edition,language,license,origin,segments,activated);create table segments(id,file_hash,coord,seg_hash,codepoints,candidate_ref);create virtual table terms using fts5(normalized,title);');text=self.raw['text'][0][0];d.execute('insert into source_files values (?,?,?,?,?,?,?,?)',(self.h,'fiction','test','he','SYNTHETIC',None,1,0));d.execute('insert into segments values (?,?,?,?,?,?)',(1,self.h,'[0, 0]',s.sha(text.encode()),len(text),None));d.execute('insert into terms(rowid,normalized,title) values (?,?,?)',(1,s.norm(text),'fiction'));d.commit();d.close()
 def tearDown(self):self.p.stop();self.tmp.cleanup()
 def verify(self):return s.verify_index(self.root,self.dbpath,self.manifest)
 def mutate(self,sql):
  d=sqlite3.connect(self.dbpath);d.execute(sql);d.commit();d.close()
 def test_valid(self):
  db,exc,r=self.verify();self.assertEqual(r['files'],1);self.assertEqual(r['rows'],1);self.assertFalse(exc);self.assertEqual(r['goldApproved'],0);db.close()
 def test_reject_activated(self):
  self.mutate('update source_files set activated=1');
  with self.assertRaisesRegex(ValueError,'activated'):self.verify()
 def test_reject_normalized_text_tamper(self):
  self.mutate("update terms set normalized='fake'");
  with self.assertRaisesRegex(ValueError,'content mismatch'):self.verify()
 def test_reject_source_change(self):
  (self.v9/(self.h+'.json')).write_text('{}');
  with self.assertRaisesRegex(ValueError,'source bytes changed'):self.verify()
 def test_reject_alt_change(self):
  self.alt.write_text('{"rows":[], "changed":true}');
  with self.assertRaisesRegex(ValueError,'alternate source ledger changed'):self.verify()
 def test_reject_manifest_change(self):
  self.manifest.write_text('{}');
  with self.assertRaisesRegex(ValueError,'manifest changed'):self.verify()
 def test_reject_extra_fts(self):
  self.mutate("insert into terms(rowid,normalized,title) values (2,'extra','fiction')");
  with self.assertRaisesRegex(ValueError,'extra index data'):self.verify()
if __name__=='__main__':unittest.main()
