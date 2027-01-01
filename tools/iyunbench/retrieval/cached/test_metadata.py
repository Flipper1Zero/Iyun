import io,json,os,subprocess,sys,tempfile,unittest,zipfile
from pathlib import Path
import numpy as np
from metadata_retrieval import Cache, read_members, sha, leaf, overlap
IN=Path(os.environ.get('CHECKPOINTS','../incoming'))
class MetadataTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c=Cache(IN)
        cls.multi=next(v for v in cls.c.by_leaf.values() if len(v)>1 and all(j in cls.c.valid_set for j in v[:2]))
        cls.i=cls.multi[0]
        cls.r=cls.c.rows[cls.i]
    def test_counts(self):
        self.assertEqual((len(self.c.rows),len(self.c.valid),len(self.c.scopes),len(self.c.by_leaf)),(14658,14649,88,5324))
    def test_exact_ambiguous_windows(self):
        p=self.c.exact(self.r['sourceSHA256'],self.r['coords'])
        self.assertEqual(p['status'],'ambiguous_windows')
        self.assertGreaterEqual(len(p['matches']),2)
        self.assertIsNone(p['quote'])
    def test_exact_span(self):
        p=self.c.exact(self.r['sourceSHA256'],self.r['coords'],self.r['span'])
        self.assertEqual(p['status'],'matched_cached_window')
        m=p['matches'][0];self.assertEqual(m['quoteSHA256'],self.r['quoteSHA256'])
        self.assertFalse(m['rawBytesReverified']);self.assertFalse(m['contentAvailable'])
        self.assertFalse(m['canonicalReferenceIndependentlyVerified']);self.assertIsNone(m['semanticAnswer'])
    def test_missing_coordinate(self):
        self.assertEqual(self.c.exact(self.r['sourceSHA256'],[999999999])['status'],'not_found')
    def test_missing_span(self):
        self.assertEqual(self.c.exact(self.r['sourceSHA256'],self.r['coords'],[900001,900003])['status'],'not_found')
    def test_unknown_digest(self):
        for digest in ('0'*64,'xyz',[],None):
            with self.subTest(digest=digest),self.assertRaises(ValueError):self.c.exact(digest,[1])
    def test_bad_coordinates(self):
        for bad in ([],[-1],[True],[0.5],[0]*9,'1'):
            with self.subTest(bad=bad),self.assertRaises(ValueError):self.c.exact(self.r['sourceSHA256'],bad)
    def test_bad_span(self):
        for bad in ([],[1,1],[-1,2],[0,True],[0,1.5]):
            with self.subTest(bad=bad),self.assertRaises(ValueError):self.c.exact(self.r['sourceSHA256'],self.r['coords'],bad)
    def test_exact_title(self):
        s=self.c.scopes[self.r['sourceSHA256']]
        p=self.c.title(s['title'],s['edition'])
        self.assertEqual(p['status'],'matched')
        self.assertEqual(p['matches'][0]['sourceSHA256'],self.r['sourceSHA256'])
        self.assertEqual(self.c.title(s['title'],'not this edition')['status'],'not_found')
    def test_no_fuzzy_title(self):
        self.assertEqual(self.c.title('Havot')['status'],'not_found')
    def test_title_ambiguity_fixture(self):
        s=self.c.scopes[self.r['sourceSHA256']]
        old=self.c.scopes.copy()
        try:
            self.c.scopes['a'*64]=dict(s,edition='hypothetical')
            self.assertEqual(self.c.title(s['title'])['status'],'ambiguous')
            self.assertEqual(self.c.title(s['title'],s['edition'])['status'],'matched')
        finally:self.c.scopes=old
    def test_phrase_fail_closed(self):
        p=self.c.phrase('a valid phrase')
        self.assertEqual(p['status'],'blocked_raw_source_unavailable')
        self.assertIsNone(p['matches'])
        self.assertIsNone(p['semanticAnswer'])
    def test_invalid_phrase(self):
        for p in ('', ' hi there ','a'*121):
            with self.subTest(p=p),self.assertRaises(ValueError):self.c.phrase(p)
    def test_ranking_leaf_diversity(self):
        p=self.c.probe(self.r['id'],unique_leaf=True)
        self.assertEqual(len({(x['sourceSHA256'],tuple(x['rawCoordinates'])) for x in p['matches']}),5)
        self.assertNotIn(self.r['id'],[x['id'] for x in p['matches']])
        self.assertFalse(p['relevanceJudged'])
    def test_original_default(self):
        self.assertFalse(self.c.probe(self.r['id'])['distinctLeaves'])
        with self.assertRaises(ValueError):self.c.probe(self.r['id'],with_context=True)
    def test_determinism(self):
        self.assertEqual(self.c.probe(self.r['id']),self.c.probe(self.r['id']))
    def test_context_only_overlap(self):
        p=self.c.probe(self.r['id'],unique_leaf=True,with_context=True)
        for m in p['matches']:
            if m['context'] is None:continue
            q=m['context']
            self.assertNotEqual(q['id'],self.r['id'])
            self.assertNotEqual(q['id'],m['id'])
            self.assertEqual(q['relationship'],'overlapping_raw_coordinates_only')
            self.assertTrue(overlap(self.c.rows[self.c.by_id[m['id']]],self.c.rows[self.c.by_id[q['id']]]))
    def test_filter(self):
        p=self.c.probe(self.r['id'],digest=self.r['sourceSHA256'])
        self.assertTrue(p['matches'])
        self.assertTrue(all(x['sourceSHA256']==self.r['sourceSHA256'] for x in p['matches']))
    def test_unknown_window(self):
        with self.assertRaises(ValueError):self.c.probe('nonexistent')
    def test_rejected_window(self):
        bad=next(x['id'] for x in self.c.rows if not x['encoded'])
        with self.assertRaises(ValueError):self.c.probe(bad)
    def test_bad_vector(self):
        for v in (np.zeros(384),np.ones(384),np.zeros(383),np.full(384,np.nan),np.full(384,np.inf),np.zeros(384,dtype=np.int32)):
            with self.subTest(v=v.shape),self.assertRaises(ValueError):self.c.rank(v)
    def test_bad_cap(self):
        for k in (-1,0,51,True):
            with self.subTest(k=k),self.assertRaises(ValueError):self.c.probe(self.r['id'],k=k)
    def test_archive_member_tamper(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'test.zip'
            with zipfile.ZipFile(p,'w') as z:
                z.writestr('source.json',b'tampered')
                z.writestr('SHA256SUMS',sha(b'original')+'  source.json\n')
            with self.assertRaises(ValueError):read_members(p,['source.json'])
    def test_pinned_member_rewrite(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'test.zip';name='full-dense-report.json'
            with zipfile.ZipFile(p,'w') as z:
                z.writestr(name,b'fake')
                z.writestr('SHA256SUMS',sha(b'fake')+'  '+name+'\n')
            with self.assertRaises(ValueError):read_members(p,[name])
    def test_cli_phrase(self):
        code=subprocess.run([sys.executable,'metadata_retrieval.py',str(IN),'phrase','word phrase'],capture_output=True,text=True,check=True)
        self.assertEqual(json.loads(code.stdout)['status'],'blocked_raw_source_unavailable')
    def test_evaluation_accounting(self):
        d=json.loads((Path(os.environ.get('IYUN_PRIVATE_DATA','.'))/'metadata-evaluation.json').read_text())
        self.assertEqual(d['probeCount']+d['editionsWithoutEligibleOverlap'],88)
        self.assertEqual(len({x['sourceSHA256'] for x in d['probeDetails']}),d['probeCount'])
        self.assertEqual(d['metrics']['distinct_leaf']['duplicateLeafSlots'],0)
        self.assertTrue(all(x['queryWindow'] not in x['conditions']['distinct_leaf_plus_context']['extraWindowIds'] for x in d['probeDetails']))
        self.assertEqual(d['independentGold'],0)
if __name__=='__main__':unittest.main()
