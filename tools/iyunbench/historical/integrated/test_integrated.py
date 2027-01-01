import copy,json,unittest
from pathlib import Path
from integrated import *
from protocol_fixture import run_cell,verify_chain
from query_bridge import hints,rrf
from calibration import choose
class ReviewTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
    cls.m=module('search_code');cls.s=cls.m.ReviewSearch()
    cls.r=review_all(cls.s,cls.m,False)
    cls.q=unique(load('packets')['items']+load('domain')['items'])
    cls.win=unique(load('windows')['rows'])
 @classmethod
 def tearDownClass(cls):cls.s.close()
 def test_count(self):self.assertEqual(self.r['questionCount'],139)
 def test_candidate_coordinate_scope(self):
    self.assertEqual(self.r['allCoordinatesIndexed'],100);self.assertEqual(self.r['allExistingCandidateCoordinatesVerifiedEitherScope'],139)
 def test_full_requested_scope(self):
    self.assertEqual(self.r['fullRequestedCandidateScopeVerified'],136);self.assertEqual(self.r['completeWindowPlans'],134)
 def test_missing_requested_sources_not_ignored(self):
    for r in self.r['rows']:
        if r['missingRequestedSourceCount']:self.assertEqual(r['windowPlan']['status'],'blocked')
 def test_media_unresolved(self):
    self.assertEqual([r['id'] for r in self.r['rows'] if r['windowPlan']['missingSegments']],['AUTH-027','V9-AUTH-040'])
 def test_no_activation(self):
    self.assertTrue(all(not r['modelFacing'] and not r['sourceRightsApproved'] and not r['expertGoldApproved'] for r in self.r['rows']))
    self.assertFalse(self.r['rankable'])
 def test_bad_pin(self):
    original=INPUTS['packets'];INPUTS['packets']=(original[0],'0'*64)
    try:
        with self.assertRaises(ValueError):load('packets')
    finally:INPUTS['packets']=original
 def test_chunk_tamper(self):
    q=self.q['BAVLI-AUTH-001'];w=copy.deepcopy(self.win[q['id']]);w['windows'][0][0]['chunkSHA256']='a'*64
    with self.assertRaises(ValueError):windows_audit(segments(q),w)
 def test_overlap_gap(self):
    q=self.q['BAVLI-AUTH-001'];w=copy.deepcopy(self.win[q['id']]);w['windows'][0][0]['start']=1
    with self.assertRaises(ValueError):windows_audit(segments(q),w)
 def test_all_or_block(self):
    q=self.win['BAVLI-AUTH-001'];r=allocate(q,[],max_windows=1)
    self.assertEqual(r['status'],'blocked');self.assertEqual(r['scheduledWindows'],[])
 def test_targeted_packet_not_full_edition(self):
    q=self.q['AUTH-001'];a=segments(q)[0];self.assertTrue(PriorTargetedReview().verify(a))
    self.assertIsNone(self.s.db.execute('select hash from source_files where hash=?',(a['file'],)).fetchone())
 def test_targeted_mismatched_metadata(self):
    a=segments(self.q['AUTH-001'])[0];a['edition']='fake'
    self.assertFalse(PriorTargetedReview().verify(a))
 def test_targeted_tampered_text(self):
    a=segments(self.q['AUTH-001'])[0];a['raw']+='fake'
    with self.assertRaises(ValueError):PriorTargetedReview().verify(a)
 def test_coverage_identity(self):
    a={'fileSHA256':'a','segmentSHA256':'b','rawCoords':[0]}; self.assertEqual(hits([a],{('a','b',(1,))})['recovered'],0)
 def test_duplicate_rank(self):
    a={'fileSHA256':'a','segmentSHA256':'b','rawCoords':[0]}
    with self.assertRaises(ValueError):hits([a,a],{('a','b',(0,))})
 def test_cluster_total(self):
    flat=[x for c in self.r['provisionalExactOverlapClusters'] for x in c]
    self.assertEqual(len(flat),139);self.assertEqual(len(set(flat)),139)
 def test_calibration_selection(self):
    a=choose(self.r);self.assertEqual(a['selectedCount'],30)
    self.assertEqual(a['distinctProvisionalClusters'],30)
    self.assertEqual(len(a['coveredProvisionalSkillTags']),23)
    self.assertTrue(all(not v['approved'] for v in a['records']))
 def test_calibration_not_model_facing(self):
    self.assertFalse(choose(self.r)['modelFacing'])
 def test_query_no_gold(self):
    self.assertEqual(query_for('What does the Mishnah say?',self.m),'mishnah say')
 def test_hint(self):
    self.assertIn('שמע',hints('Explain Shema and its deadlines.'))
 def test_rrf_dedup(self):
    a={'fileSHA256':'a','segmentSHA256':'b','rawCoords':[0]};self.assertEqual(rrf([[a],[a]]),[a])
 def test_rrf_duplicate_in_list(self):
    a={'fileSHA256':'a','segmentSHA256':'b','rawCoords':[0]}
    with self.assertRaises(ValueError):rrf([[a,a]])
class ProtocolTests(unittest.TestCase):
 def test_closed(self):
    a=run_cell('B0');self.assertEqual(a['toolReceipt']['calls'],0);self.assertEqual(a['finalState'],'abstain')
 def test_oracle(self):
    a=run_cell('B1');self.assertEqual(a['toolReceipt']['calls'],0);self.assertEqual(a['fixtureMissingRoles'],[])
 def test_lexical_scope(self):
    a=run_cell('B2');self.assertTrue(set(x['tool'] for x in a['toolReceipt']['trace'])<= {'search','lookup'})
 def test_multihop(self):
    a=run_cell('B4');self.assertEqual(set(x['tool'] for x in a['toolReceipt']['trace']),{'search','lookup','links','dictionary','editions','catalog'})
 def test_skills(self):
    a,b=run_cell('B4'),run_cell('B5');self.assertEqual(a['sourcePin'],b['sourcePin']);self.assertEqual(a['toolReceipt']['cellPin'],b['toolReceipt']['cellPin']);self.assertEqual(len(b['skillIDs']),8);self.assertNotEqual(a['skillPin'],b['skillPin'])
 def test_repair(self):
    a=run_cell('B6');self.assertEqual(a['repairAttempts'],1);self.assertEqual(a['fixtureMissingRoles'],[])
 def test_denied_tool(self):
    a=run_cell('B6','invalid-tool');self.assertEqual(a['finalState'],'abstain');self.assertFalse(a['toolReceipt']['trace'][0]['ok'])
 def test_exhausted(self):
    a=run_cell('B6','exhausted');self.assertEqual(a['toolReceipt']['calls'],1);self.assertEqual(a['finalState'],'abstain')
 def test_unavailable(self):
    a=run_cell('B2','unavailable');self.assertEqual(a['finalState'],'abstain')
 def test_chain_tamper(self):
    a=run_cell('B5');self.assertTrue(verify_chain(a));a['eventChain'][1]['payloadPin']='x';self.assertFalse(verify_chain(a))
 def test_blocked_cells(self):
    for x in ('B3','B7','R0','P0','real'):
        with self.assertRaises(ValueError):run_cell(x)
 def test_never_rank(self):
    a=run_cell('B6');self.assertFalse(a['rankable']);self.assertEqual(a['actualModelCalls']+a['networkCalls']+a['paidBudget'],0)
if __name__=='__main__':unittest.main()
