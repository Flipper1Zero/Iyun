import copy,datetime,json,unittest,base64
from pathlib import Path
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding,PublicFormat
from intake import validate,digest,canonical,source_scopes
from consolidate import consolidate

def sign(p,k): return {'payload':copy.deepcopy(p),'signature':base64.b64encode(k.sign(canonical(p))).decode()}
def pub(k):return k.public_key().public_bytes(Encoding.Raw,PublicFormat.Raw).hex()
NOW=datetime.datetime(2027,1,1,9,0,tzinfo=datetime.timezone.utc)
def make():
 keys={x:Ed25519PrivateKey.generate() for x in ['owner','rights','one','two','adj']}
 proposal={'id':'fiction:example','claimDrafts':[{'id':'c1','evidenceAnchors':[{'fileSHA256':'b'*64,'title':'Fictional source','edition':'Fictional edition','sourceScope':'full-edition'}]}],'scopeReviewHold':None,'gold':None,'semanticApproved':False,'modelFacing':False,'eligibleForRun':False,'trainingAllowed':False}
 proposal['proposalPin']=digest(proposal)
 times={'issuedAt':'2027-01-01T00:00:00Z','expiresAt':'2027-01-02T00:00:00Z'}
 p={'schema':'iyun-review-registry/1','mode':'fixture','campaign':'fictional','principals':[{'principal':x,'subject':'subject:'+x,'role':r,'publicKey':pub(keys[x]),'qualification':'fictional fixture','active':True} for x,r in [('rights','source-rights'),('one','reviewer'),('two','reviewer'),('adj','adjudicator')]],'revokedReceiptIDs':[],'authorAssignments':{proposal['proposalPin']:'subject:author'},**times}
 reg=sign(p,keys['owner'])
 common={'schema':'iyun-review-receipt/1','mode':'fixture','campaign':'fictional','proposalPin':proposal['proposalPin'],'registryPin':digest(p),**times}
 rights=sign({**common,'kind':'rights','principal':'rights','receiptID':'rights','scopes':source_scopes(proposal),'evidence':'fictional evidence','rationale':'fictional rationale','purposes':['private-review']},keys['rights'])
 claim={'decision':'supported','rationale':'fictional claim','criticalErrors':[]}
 reviews=[sign({**common,'kind':'review','principal':x,'receiptID':x,'claims':{'c1':claim},'alternatives':[],'scopeChecked':True},keys[x]) for x in ['one','two']]
 adj=sign({**common,'kind':'adjudication','principal':'adj','receiptID':'adj','rightsPin':digest(rights),'reviewPins':sorted(map(digest,reviews)),'claims':{'c1':claim},'alternatives':[],'rationale':'fictional adjudication','scopeChecked':True},keys['adj'])
 return {'proposal':proposal,'envelope':reg,'owner_key':pub(keys['owner']),'registry_pin':digest(p),'author_subject':'subject:author','rights':rights,'reviews':reviews,'adjudication':adj,'now':NOW,'mode':'fixture'},keys
class IntakeTests(unittest.TestCase):
 def check_bad(self,a):
  with self.assertRaises(ValueError):validate(**a)
 def test_fixture_passes_without_activation(self):
  a,k=make();r=validate(**a)
  self.assertEqual(r['status'],'review-bundle-complete-pending-release')
  self.assertTrue(r['fixtureOnly'])
  self.assertFalse(any(r[x] for x in ('goldActivated','modelFacing','trainingActivated','providerRunAuthorized')))
 def test_fixture_cannot_enter_real_mode(self):
  a,k=make();a['mode']='review';self.check_bad(a)
 def test_wrong_root(self):
  a,k=make();a['owner_key']=pub(Ed25519PrivateKey.generate());self.check_bad(a)
 def test_wrong_pin(self):
  a,k=make();a['registry_pin']='f'*64;self.check_bad(a)
 def test_modified_proposal(self):
  a,k=make();a['proposal']['id']='altered';self.check_bad(a)
 def test_scope_hold(self):
  a,k=make();p=a['proposal'];p['scopeReviewHold']='missing evidence';p['proposalPin']=digest({x:y for x,y in p.items() if x!='proposalPin'});self.check_bad(a)
 def test_expiry(self):
  a,k=make();a['now']=NOW+datetime.timedelta(days=2);self.check_bad(a)
 def test_same_reviewer(self):
  a,k=make();a['reviews'][1]=a['reviews'][0];self.check_bad(a)
 def test_unsigned_edit(self):
  a,k=make();a['rights']['payload']['purposes'].append('training');self.check_bad(a)
 def test_wrong_source_scope_even_valid_signature(self):
  a,k=make();a['rights']['payload']['scopes'][0]['scope']='targeted-section';a['rights']=sign(a['rights']['payload'],k['rights']);self.check_bad(a)
 def test_non_independent_registry(self):
  a,k=make();p=a['envelope']['payload'];p['principals'][2]['subject']=p['principals'][1]['subject'];a['envelope']=sign(p,k['owner']);a['registry_pin']=digest(p);self.check_bad(a)
 def test_author_binding(self):
  a,k=make();a['author_subject']='subject:another';self.check_bad(a)
 def test_revoked_registry_receipt(self):
  a,k=make();p=a['envelope']['payload'];p['revokedReceiptIDs']=['one'];a['envelope']=sign(p,k['owner']);a['registry_pin']=digest(p);self.check_bad(a)
 def test_adjudicator_cannot_disregard_two_unsupported(self):
  a,k=make()
  for i,name in enumerate(['one','two']):
   p=a['reviews'][i]['payload'];p['claims']['c1']['decision']='unsupported';a['reviews'][i]=sign(p,k[name])
  p=a['adjudication']['payload'];p['reviewPins']=sorted(map(digest,a['reviews']));a['adjudication']=sign(p,k['adj'])
  self.assertEqual(validate(**a)['status'],'revision-required')
 def test_adjudicator_cannot_hide_out_of_scope(self):
  a,k=make();p=a['reviews'][0]['payload'];p['claims']['c1']['decision']='out-of-scope';a['reviews'][0]=sign(p,k['one'])
  p=a['adjudication']['payload'];p['reviewPins']=sorted(map(digest,a['reviews']));a['adjudication']=sign(p,k['adj'])
  self.assertEqual(validate(**a)['unresolvedClaims'],['c1'])
 def test_no_hidden_mutation(self):
  a,k=make();before=copy.deepcopy(a);validate(**a);self.assertEqual(a,before)
 def test_full_private_review_coverage(self):
  r=consolidate();self.assertEqual(r['questions'],139);self.assertEqual(r["draftClaims"],651);self.assertEqual(r["exactAnchorsVerified"],695);self.assertEqual(r['expertGoldApproved'],0)
  self.assertEqual(r['rightsTriage']['exactMetadataVerified'],r['sourceEditionScopes'])
  self.assertEqual(r['rightsTriage']['rightsApproved'],0)
 def test_missing_commentary_held(self):
  rows=json.loads(Path('question-coverage-ledger.json').read_text())['questions'];by={q['id']:q for q in rows}
  for id in ('AUTH-028','AUTH-033','AUTH-034'):
   self.assertTrue(by[id]['scopeHold']);self.assertFalse(by[id]['goldApproved'])
if __name__=='__main__':unittest.main()
