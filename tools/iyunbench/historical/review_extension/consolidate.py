"""Consolidate 139 authoring proposals and exact-license metadata, never grant rights or gold."""
import csv,collections,hashlib,json,sqlite3,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'iyunbench-gold-review'))
from draft_gold import pin,sha,require
import review_packet
from build_extension import build

OLD=ROOT/'iyunbench-gold-review'
V8=ROOT/'iyunbench-v8/reports'
V9=ROOT/'iyunbench-v9/reports'
def read(path):return json.loads(path.read_text())
def dump(path,obj):Path(path).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
def filepin(path,expected):
 b=path.read_bytes()
 require(sha(b)==expected,f'input pin changed: {path.name}')
 return json.loads(b)
def consolidate():
 new,report=build()
 domain=read(OLD/'private-domain-answer-proposals.json')
 pilot=read(OLD/'private-pilot-answer-proposals.json')
 allq=domain['items']+pilot['items']+new
 contract=read(ROOT/'iyunbench-integrated/private-question-review-contracts.json')
 require(len(allq)==len({q['id'] for q in allq})==contract['count']==139,'bad question count')
 by={q['id']:q for q in contract['records']}
 require(set(by)=={q['id'] for q in allq},'question mismatch')
 for q in allq:
  require(q['inputPacketPin']==by[q['id']]['packetPin'],'input question pin mismatch')
 stats=review_packet.verify(allq,review_packet.inputs())
 stats.update({'scopeReviewHolds':sum(bool(q.get('scopeReviewHold')) for q in allq),'actualGoldApproved':0,'actualModelCalls':0,'spentUSD':0})
 stats['notHeldByPromptScope']=stats['questions']-stats['scopeReviewHolds']
 dump('private-domain-answer-proposals.json',domain)
 dump('private-pilot-answer-proposals.json',{'scope':'Combined old and new private draft proposals, not gold','items':pilot['items']+new})
 review_packet.main()
 # Explicitly separate exact source metadata from actual rights.
 full=filepin(V9/'full-library-private-manifest.json','92d54d2b9ad627dcb10f96adf5d4ac1f142fdfc09f32ff35d84dc2f5de7b09e6')
 alt=read(V8/'private-bavli-ledger.json')
 target=filepin(V8/'private-source-packet-ledger.json','4e2b6ba3424b76c1c7419679af1538b35b60d23f219216c71b80f8a45fd42d7c')
 fullby={x['sha256']:x for x in full['entries'] if x.get('sha256') and x['status']=='staged_unapproved'}
 altby={x['sha256']:x for x in alt['rows'] if x.get('sha256') and x['status']=='staged_unapproved'}
 targetby={x['textSha256']:x for x in target['rows'] if x.get('textSha256') and x['status']=='exact_edition_candidate'}
 keys=collections.defaultdict(set)
 for q in allq:
  for c in q['claimDrafts']:
   for a in c.get('evidenceAnchors',[c.get('evidenceAnchor')]):
    keys[(a.get('sourceScope','full-edition'),a['fileSHA256'],a['edition'],a['title'])].add(q['id'])
 rows=[]
 for (scope,digest,edition,title),ids in sorted(keys.items()):
  r={'scope':scope,'digest':digest,'title':title,'edition':edition,'questions':sorted(ids),' metadataExactDigestVerified':False,'sourceLocator':None,'declaredLicense':None,'originDiscrepancy':None,'localInferenceAllowed':False,'providerTransferAllowed':False,'trainingAllowed':False,'rightsDecision':'PENDING independent scope and attribution review'}
  if scope=='full-edition':
   x=fullby.get(digest) or altby.get(digest)
   if x:
    require(x['title']==title and x['edition']==edition and not x['authorizedForBenchmark'],'manifest metadata mismatch')
    p=(V9.parent/'private-full-corpus'/x['packet']) if digest in fullby else V8/'private-bavli-packets'/x['privatePacket']
    require(sha(p.read_bytes())==digest,'edition bytes no longer match')
    r.update({'metadataExactDigestVerified':True,'sourceLocator':x.get('sourceOrigin',x.get('origin')),'declaredLicense':x.get('license'),'originDiscrepancy':x.get('originDiscrepancy',False),'manifestType':'full-library' if digest in fullby else 'alternate-Bavli'})
  elif scope=='targeted-section':
   L=targetby.get(digest)
   if L:
    x=read(V8/'private-source-packets'/L['packet'])
    require(x['textSha256']==digest==sha(json.dumps(x['text'],ensure_ascii=False,separators=(',',':')).encode()),'section text digest mismatch')
    require(x['title']==title and x['versionTitle']==edition and not x['sourceAuthorized'],'section metadata mismatch')
    r.update({'metadataExactDigestVerified':True,'sourceLocator':x.get('source'),'sourceReference':x['ref'],'declaredLicense':x.get('license'),'originDiscrepancy':None,'manifestType':'targeted-section'})
  r.pop(' metadataExactDigestVerified')
  r.setdefault('metadataExactDigestVerified',False)
  lic=r['declaredLicense'] or ''
  if not r['metadataExactDigestVerified'] or r['originDiscrepancy']:
   r['triage']='HOLD missing exact provenance or discrepant origin'
  elif 'NC' in lic.upper() or lic.lower() in ['', 'unknown','copyright']:
   r['triage']='OWNER/PERMISSION review required; no activation'
  elif lic.upper().startswith(('CC-BY','CC0')) or lic.lower()=='public domain':
   r['triage']='Candidate for rights review; confirm scope, exact edition, digitization and attribution'
  else:r['triage']='HOLD unclassified license'
  rows.append(r)
 summary={'sourceScopes':len(rows),'exactMetadataVerified':sum(r['metadataExactDigestVerified'] for r in rows),'licenseDistribution':dict(collections.Counter(r['declaredLicense'] or 'unknown' for r in rows)),'triageDistribution':dict(collections.Counter(r['triage'] for r in rows)),'rightsApproved':0,'localInferenceApproved':0,'providerTransferApproved':0,'trainingApproved':0}
 dump('source-rights-triage.json',{'scope':'Metadata only. No legal clearance, no permission or processing authorization.', 'summary':summary,'sources':rows})
 stats['rightsTriage']=summary
 dump('consolidated-summary.json',stats)
 dump('question-coverage-ledger.json',{'questions':[{'id':q['id'],'proposalPin':q['proposalPin'],'claimCount':len(q['claimDrafts']),'scopeHold':q.get('scopeReviewHold'),'goldApproved':False,'eligibleForRun':False,'reviewer1':None,'reviewer2':None,'adjudicator':None} for q in allq],'scope':'Visible authoring only, not a blind holdout.'})
 return stats

if __name__=='__main__':print(consolidate())
