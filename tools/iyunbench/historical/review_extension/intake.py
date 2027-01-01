"""Offline intake for externally authenticated expert-review receipts.

The project supplies no trusted owner key or actual registry. Validators never
activate a source, a gold dataset, a training run, or a provider call.
"""
from __future__ import annotations
import argparse,base64,copy,hashlib,json,re
from datetime import datetime,timezone
from pathlib import Path
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

ROLES={'source-rights','reviewer','adjudicator'}
PURPOSES={'private-review','local-inference','provider-transfer','training'}
STATE={'supported','unsupported','uncertain','out-of-scope'}
SHA=re.compile(r'^[a-f0-9]{64}$')
def check(ok,message):
 if not ok:raise ValueError(message)
def canonical(x):return json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
def digest(x):return hashlib.sha256(canonical(x)).hexdigest()
def plain(x):return isinstance(x,str) and bool(x.strip()) and len(x)<=16000
def exact(o,keys):return type(o)is dict and set(o)==set(keys.split())
def hexkey(s):return isinstance(s,str) and bool(SHA.fullmatch(s))
def ts(s):
 check(isinstance(s,str) and s.endswith('Z'),'UTC timestamp required')
 return datetime.fromisoformat(s[:-1]+'+00:00')
def within(p,now):
 check(ts(p['issuedAt'])<=now<ts(p['expiresAt']),'receipt expired/not yet valid')
def verify(envelope,key):
 check(exact(envelope,'payload signature') and type(envelope['payload'])is dict and hexkey(key),'invalid signed envelope/key')
 try:
  Ed25519PublicKey.from_public_bytes(bytes.fromhex(key)).verify(base64.b64decode(envelope['signature'],validate=True),canonical(envelope['payload']))
 except Exception as e:raise ValueError('signature failed') from e
 return copy.deepcopy(envelope['payload'])
def registry(envelope,owner_key,expected_registry_pin,now,mode):
 p=verify(envelope,owner_key)
 check(exact(p,'schema mode campaign issuedAt expiresAt principals revokedReceiptIDs authorAssignments') and p['schema']=='iyun-review-registry/1' and p['mode']==mode,'wrong registry schema/mode')
 check(digest(p)==expected_registry_pin,'registry not externally pinned')
 within(p,now)
 check(plain(p['campaign']) and type(p['principals'])is list and bool(p['principals']) and type(p['revokedReceiptIDs'])is list,'bad registry')
 check(all(plain(x) for x in p['revokedReceiptIDs']) and len(set(p['revokedReceiptIDs']))==len(p['revokedReceiptIDs']),'bad revocation list')
 by={};keys=set();subjects=set()
 for a in p['principals']:
  check(exact(a,'principal subject role publicKey qualification active') and all(plain(a[k]) for k in ['principal','subject','qualification']) and a['role'] in ROLES and hexkey(a['publicKey']),'bad principal')
  check(type(a['active'])is bool and a['principal'] not in by and a['publicKey'] not in keys and a['subject'] not in subjects and a['publicKey']!=owner_key,'non-independent principal')
  by[a['principal']]=a;keys.add(a['publicKey']);subjects.add(a['subject'])
 check(type(p['authorAssignments'])is dict and all(hexkey(k) and plain(v) for k,v in p['authorAssignments'].items()),'invalid author assignment')
 return p,by
def read_receipt(e,reg,by,role,kind,now,proposal_pin):
 raw=e.get('payload',{})
 check(type(raw)is dict and raw.get('principal') in by,'unknown principal')
 person=by[raw['principal']]
 check(person['role']==role and person['active'] is True,'wrong or inactive role')
 p=verify(e,person['publicKey'])
 check(p.get('schema')=='iyun-review-receipt/1' and p.get('kind')==kind and p.get('mode')==reg['mode'] and p.get('campaign')==reg['campaign'] and p.get('proposalPin')==proposal_pin,'receipt scope mismatch')
 check(p.get('registryPin')==digest(reg),'wrong registry revision')
 check(plain(p.get('receiptID')) and p['receiptID'] not in reg['revokedReceiptIDs'],'receipt revoked or missing ID')
 within(p,now)
 return p
COMMON='schema kind mode campaign proposalPin registryPin principal receiptID issuedAt expiresAt'
def source_scopes(proposal):
 scopes=set()
 for c in proposal['claimDrafts']:
  for a in c.get('evidenceAnchors',[c.get('evidenceAnchor')]):
   scopes.add((a.get('sourceScope','full-edition'),a['fileSHA256'],a['title'],a['edition']))
 return [{'scope':s,'digest':h,'title':t,'edition':e} for s,h,t,e in sorted(scopes)]
def validate(proposal,envelope,owner_key,registry_pin,author_subject,rights,reviews,adjudication,*,now=None,mode='review'):
 check(mode in ('review','fixture'),'invalid mode')
 now=now or datetime.now(timezone.utc)
 check(type(proposal)is dict and hexkey(proposal.get('proposalPin')),'bad proposal')
 raw={k:v for k,v in proposal.items() if k!='proposalPin'}
 check(digest(raw)==proposal['proposalPin'],'proposal digest mismatch')
 check(proposal.get('gold') is None and proposal.get('semanticApproved') is False and proposal.get('modelFacing') is False and proposal.get('eligibleForRun') is False and proposal.get('trainingAllowed') is False,'input must be unapproved')
 check(plain(author_subject),'independent author subject required')
 check(not proposal.get('scopeReviewHold'),'scope held; create corrected repinned proposal and repeat review')
 claims=[c['id'] for c in proposal['claimDrafts']]
 check(claims and len(set(claims))==len(claims),'invalid claims')
 sources=source_scopes(proposal);check(sources and all(hexkey(s['digest']) for s in sources),'missing exact sources')
 reg,by=registry(envelope,owner_key,registry_pin,now,mode)
 pp=proposal['proposalPin']
 check(reg['authorAssignments'].get(pp)==author_subject,'author identity not independently assigned')
 permission=read_receipt(rights,reg,by,'source-rights','rights',now,pp)
 check(exact(permission,COMMON+' scopes evidence rationale purposes'), 'rights fields mismatch')
 check(permission['scopes']==sources and plain(permission['evidence']) and plain(permission['rationale']),'source scope/evidence mismatch')
 purpose=permission['purposes'];check(type(purpose)is list and set(purpose)<=PURPOSES and len(set(purpose))==len(purpose) and 'private-review' in purpose,'missing review permission')
 check(type(reviews)is list and len(reviews)==2,'two expert reviews required')
 rs=[read_receipt(e,reg,by,'reviewer','review',now,pp) for e in reviews]
 for r in rs:
  check(exact(r,COMMON+' claims alternatives scopeChecked'), 'review schema mismatch')
  check(type(r['claims'])is dict and set(r['claims'])==set(claims) and r['scopeChecked'] is True and type(r['alternatives'])is list and all(plain(x) for x in r['alternatives']),'review incomplete')
  for d in r['claims'].values():check(exact(d,'decision rationale criticalErrors') and d['decision'] in STATE and plain(d['rationale']) and type(d['criticalErrors'])is list and all(plain(x) for x in d['criticalErrors']),'invalid per-claim review')
 adj=read_receipt(adjudication,reg,by,'adjudicator','adjudication',now,pp)
 check(exact(adj,COMMON+' reviewPins rightsPin claims alternatives rationale scopeChecked'), 'adjudication schema mismatch')
 check(adj['reviewPins']==sorted(digest(x) for x in reviews) and adj['rightsPin']==digest(rights),'receipt binding mismatch')
 check(type(adj['claims'])is dict and set(adj['claims'])==set(claims) and adj['scopeChecked'] is True and plain(adj['rationale']) and type(adj['alternatives'])is list and all(plain(x) for x in adj['alternatives']),'adjudication incomplete')
 actors=[permission]+rs+[adj]
 check(len({x['principal'] for x in actors})==len({x['receiptID'] for x in actors})==4,'reused principal/receipt')
 check(author_subject not in {by[x['principal']]['subject'] for x in actors},'author cannot review own answer')
 bad=[];disputes=[]
 for k in claims:
  d=adj['claims'][k]
  check(exact(d,'decision rationale criticalErrors') and d['decision'] in STATE and plain(d['rationale']) and type(d['criticalErrors'])is list and all(plain(x) for x in d['criticalErrors']),'invalid adjudication')
  decisions=[r['claims'][k]['decision'] for r in rs]
  if decisions[0]!=decisions[1] or any(r['claims'][k]['criticalErrors'] for r in rs):disputes.append(k)
  if d['decision']!='supported' or d['criticalErrors'] or decisions==['unsupported','unsupported'] or any(v=='out-of-scope' for v in decisions):bad.append(k)
 # A complete review bundle does not authorize a benchmark run; neither this validator
 # nor its output may mutate the source bank, make a permit, or enroll gold itself.
 return {'schema':'iyun-intake-report/1','mode':mode,'proposalPin':pp,'registryPin':registry_pin,'receiptPins':sorted(digest(x) for x in [rights,*reviews,adjudication]),'status':'review-bundle-complete-pending-release' if not bad else 'revision-required','claimConflicts':disputes,'unresolvedClaims':bad,'declaredPurposes':purpose if mode=='review' else [],'fixtureOnly':mode=='fixture','goldActivated':False,'modelFacing':False,'trainingActivated':False,'providerRunAuthorized':False}
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('bundle',type=Path);p.add_argument('--trusted-owner-public-key',required=True);p.add_argument('--trusted-registry-pin',required=True)
 a=p.parse_args();b=json.loads(a.bundle.read_text())
 check(exact(b,'proposal registry authorSubject rights reviews adjudication'),'invalid bundle fields')
 # CLI cannot accept a fixture trust chain in real mode and never generates keys.
 out=validate(b['proposal'],b['registry'],a.trusted_owner_public_key,a.trusted_registry_pin,b['authorSubject'],b['rights'],b['reviews'],b['adjudication'])
 print(json.dumps(out,indent=2,ensure_ascii=False))
if __name__=='__main__':main()
