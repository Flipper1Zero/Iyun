#!/usr/bin/env python3
"""Create private AI-authored review candidates from verified prior pin metadata.
Never reads original source JSON, executes archived code, or calls providers.
Only metadata checks, not source verification or Torah grading.
"""
import argparse, collections, hashlib, json, re, zipfile
from pathlib import Path

NAMES = {
 "catalog": "IyunBench-Leviathan-88-Edition-Local-Semantic-Index.zip",
 "base": "IyunBench-Leviathan-Full-Local-Dense-Index.zip",
 "pilot": "IyunBench-Leviathan-Authorized-Local-Torah-Pilot.zip",
 "prior": "IyunBench-139-Question-Private-Review-Checkpoint.zip",
 "restore": "IyunBench-Leviathan-Recovery-and-Retrieval-Checkpoint.zip",
}
DIGESTS = {
 "catalog":"cb56ffdb79c0d8e5fc878711aed9d2e1cf62292002a3daa87db2be4db67acb5f",
 "base":"6e49f47ee8f913b16900fbba73337593757bfbfd836ec6abfdee292f7d67c7af",
 "pilot":"960f2a0ccebee883a00efae7a3618b829255d4c232e5815e04153e7dc63aa6dc",
 "prior":"70ff7f2067324c35b3e5ba1db6c0a4428230b2dd98d2ad6ad4c4723a9ea130dc",
 "restore":"6496b0ff117af0a6f2bc4ba561fcca7a7b2f74b8035066e33eaf7d9b2b3ea947"
}
GENRES = ["Mishnah commentary","Yerushalmi textual gloss","Tanakh commentary","Responsa / historical correspondence","Minor tractate commentary (Bavli edition)","Halakhic commentary","Chasidut"]
def h(x): return hashlib.sha256(x).hexdigest()
def canon(x): return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
def unpack(z,p): return json.loads(z.read(p))
def require(v,msg):
 if not v: raise ValueError(msg)
def sha_ok(x): return isinstance(x,str) and re.fullmatch('[0-9a-f]{64}',x) is not None
def genre(t):
 if t.startswith('Boaz on '): return GENRES[0]
 if t.startswith('Haggahot Rabbi Menachem'): return GENRES[1]
 if t in ('Ibn Ezra on Esther','Malbim on Deuteronomy'): return GENRES[2]
 if t in ('Epistle of Rav Sherira Gaon','Havot Yair'): return GENRES[3]
 if t.startswith("Haggahot Ya'avetz"): return GENRES[4]
 if t.startswith('Haggahot of Radal'): return GENRES[5]
 if t=='Keter Shem Tov': return GENRES[6]
 raise ValueError('unknown classification')
def family(t):
 if t.startswith('Boaz on Mishnah '): return 'Mishnah / '+t.split('Boaz on Mishnah ')[1]
 if t=='Boaz on Pirkei Avot': return 'Mishnah / Avot'
 if t.startswith('Haggahot Rabbi Menachem'): return 'Yerushalmi / '+t.split('on Jerusalem Talmud ')[1]
 return t
def old_anchors(item):
 for c in item.get('claimDrafts',[]):
  yield from c.get('evidenceAnchors',[])
  if c.get('evidenceAnchor'): yield c['evidenceAnchor']
def load_inputs(folder):
 z={}; checks=[]
 for k,n in NAMES.items():
  data=(folder/n).read_bytes()
  require(h(data)==DIGESTS[k],f'archive digest mismatch: {n}')
  z[k]=zipfile.ZipFile(folder/n)
  require(z[k].testzip() is None, f'CRC: {n}')
  if k!='prior':
   for line in z[k].read('SHA256SUMS').decode().splitlines():
    digest,p=line.split(maxsplit=1);p=p.lstrip('* ')
    require(h(z[k].read(p))==digest,f'file digest {p}')
    checks.append(k+':'+p)
 manifest=unpack(z['restore'],'restore-manifest.json')
 require(next(x for x in manifest['archives'] if x['file']==NAMES['prior'])['sha256']==DIGESTS['prior'],'prior pin mismatch')
 previous=[]
 for p in ('private-pilot-answer-proposals.json','private-domain-answer-proposals.json','private-opening-answer-proposals.json'):
  previous += unpack(z['prior'],'iyunbench-review-extension/'+p)['items']
 prior_ids={r['id'] for r in previous}
 require(len(prior_ids)==139,'prior bank incomplete')
 require(sum(len(list(old_anchors(r))) for r in {r['id']:r for r in previous}.values())==695,'prior anchor inventory incomplete')
 old=set(); old_q=set(); old_titles=set(); old_quote_hashes=set(); old_segments=set()
 for r in previous:
  old_q.add(r.get('question',r.get('questionEnglish','')).strip().casefold())
  for a in old_anchors(r):
   old_titles.add(a['title'])
   if a.get('quoteSHA256'): old_quote_hashes.add(a['quoteSHA256'])
   if a.get('segmentSHA256'): old_segments.add(a['segmentSHA256'])
   old.add((a.get('sourceSHA256',a.get('fileSHA256')),tuple(a['rawCoordinates'])))
 scopes={}
 for r in unpack(z['catalog'],'catalog-source-scope-report.json')['sources']:
  require(r['declaredLicense']=='Public Domain' and r['privateLocalDevelopmentOnly'] is True and all(not r[k] for k in ('trainingAllowed','remoteTransferAllowed','publicationAllowed','goldApproved','rankable')),'unexpected catalog scope')
  scopes[r['sourceSHA256']]=r
 for r in unpack(z['pilot'],'actual-pd-retrieval-report.json')['scopes']:
  require(r['declaredLicense']=='Public Domain' and r['privateLocalInferenceOnly'] is True and all(not r[k] for k in ('training','remoteTransfer','publication','goldApproved','rankable')),'unexpected pilot scope')
  scopes[r['sourceSHA256']]=r
 require(len(scopes)==88,'owner scope count mismatch')
 report=unpack(z['catalog'],'extended-dense-verification.json')
 require(report['sourceScopesVerified']==88 and report['sourceWindowsVerified']==14658 and report['goldApproved']==0,'prior verification mismatch')
 rows=unpack(z['base'],'full-dense-window-manifest.json')+unpack(z['catalog'],'catalog-dense-window-manifest.json')
 require(len(rows)==14658,'window count mismatch')
 seen=set(); grouped=collections.defaultdict(list)
 for r in rows:
  k=(r['sourceSHA256'],tuple(r['coords']),tuple(r['span']))
  require(k not in seen,'duplicate window');seen.add(k)
  require(r['sourceSHA256'] in scopes and all(sha_ok(r[x]) for x in ('sourceSHA256','segmentSHA256','quoteSHA256')),'unknown source or invalid digest')
  require(len(r['coords'])>0 and all(type(i)==int and i>=0 for i in r['coords']) and len(r['span'])==2 and 0<=r['span'][0]<r['span'][1]<=r['span'][0]+1500,'bad coordinate or span')
  grouped[r['sourceSHA256']].append(r)
 require(len(grouped)==88, 'scope missing windows')
 return scopes,grouped,old,old_q,old_titles,old_quote_hashes,old_segments,checks

# Content question seeds. The passage has NOT been read by this author; every
# prompt is conditional and must be accepted or re-authored by qualified experts.
def load_specs(folder):
    import os
    path=Path(os.environ.get("IYUN_PRIVATE_DATA",str(folder)))/"private-question-specs.json"
    require(path.is_file() and not path.is_symlink(), "private question specifications required; no reviewed questions are distributed")
    specs=json.loads(path.read_text())
    require(type(specs) is list and len(specs)==40 and all(type(r) is list and len(r)==3 and all(type(v) is str and v.strip() for v in r) for r in specs), "invalid private question specifications")
    return specs

def make(folder):
 scopes,grouped,old,old_q,old_titles,old_quotes,old_segments,checks=load_inputs(folder)
 by_title={v['title']:h for h,v in scopes.items()}
 require(len(by_title)==88,'title ambiguity')
 used=set(); candidates=[]; controls=[]; keys=[]
 def pin(s,r):
  source=scopes[s]
  return {'sourceSHA256':s,'title':source['title'],'edition':source['edition'],'declaredLicense':'Public Domain','origin':source.get('sourceLocator',source.get('sourceOrigin')),'rawCoordinates':r['coords'],'start':r['span'][0],'endExclusive':r['span'][1],'quoteSHA256':r['quoteSHA256'],'segmentSHA256':r['segmentSHA256'],'windowId':r['id'],'originalBytesReadThisRun':False,'priorExactSourceVerification':True,'canonicalReferenceVerified':False}
 def choose(s,avoid_used=True, want_long=False):
  xs=[r for r in sorted(grouped[s],key=lambda r:(tuple(r['coords']),r['span'])) if r['encoded'] and r['span'][0]==0]
  def acceptable(r):
   cid=(s,tuple(r['coords']))
   return cid not in old and r['quoteSHA256'] not in old_quotes and r['segmentSHA256'] not in old_segments and (not avoid_used or cid not in used)
  xs=[r for r in xs if acceptable(r)]
  require(xs, f'no novel eligible coordinate for {scopes[s]["title"]}')
  # Prefer substantial windows for semantic prompts, then deterministic variation across leaf coordinates.
  if want_long:
   mx=max(len_ for len_ in (r['span'][1] for r in xs)); cutoff=min(100,mx)
   xs=[r for r in xs if r['span'][1]>=cutoff]
  xs.sort(key=lambda r:h(('IyunBench-private-draft-expansion-v1|'+r['id']+'|'+str(len(used))).encode()))
  r=xs[0];used.add((s,tuple(r['coords'])))
  return r
 for t,task,q in load_specs(folder):
  s=by_title[t];r=choose(s,want_long=True); p=pin(s,r)
  ident=f'EXP-S-{len(candidates)+1:03d}'
  require(q.strip().casefold() not in old_q,'prior exact question overlap')
  candidates.append({'id':ident,'question':q,'genre':genre(t),'taskType':task,'sourceFamily':family(t),'sourcePin':p,'reviewLane':'private_authoring_candidate','answer':None,'rubric':None,'sourceContentReviewedByAuthor':False,'requiresSourceMaterialization':True,'reviewersRequired':2,'reviewStatus':'unreviewed','goldApproved':False,'eligibleForRun':False,'rankable':False,'heldout':False,'visibleDuringDevelopment':True,'trainingAllowed':False,'remoteTransferAllowed':False,'publicationAllowed':False,'sameTitleInPriorBank':t in old_titles,'candidateSubjectToReplacement':True})
 # One coverage control for each exact approved edition, not 88 additional Torah questions.
 for t,s in sorted(by_title.items()):
  try:r=choose(s)
  except ValueError:r=choose(s,False)
  p=pin(s,r);ident=f'EXP-I-{len(controls)+1:03d}'
  controls.append({'id':ident,'kind':'exact_manifest_coordinate','genre':genre(t),'sourceFamily':family(t),'input':{k:p[k] for k in ('sourceSHA256','title','edition','rawCoordinates','start','endExclusive')},'prompt':'Resolve only the exact approved edition and raw span. Report verified identity and cite it as a private raw coordinate, not an independently checked canonical citation.','notSemanticScore':True,'rankable':False,'visibleDuringDevelopment':True})
  keys.append({'id':ident,'expectedStatus':'manifest_match','expectedPin':p})
 for g in GENRES:
  t=next(t for t in sorted(by_title) if genre(t)==g);s=by_title[t];r=choose(s,False);p=pin(s,r)
  for kind in ('unknown_digest','missing_coordinate'):
   inp={k:p[k] for k in ('sourceSHA256','title','edition','rawCoordinates','start','endExclusive')}
   if kind=='unknown_digest':inp['sourceSHA256']=h(('NOT A SOURCE|'+s).encode())
   else:inp['rawCoordinates']=[10**9]+inp['rawCoordinates'][1:]
   ident=f'EXP-N-{len(controls)-87:03d}'
   prompt='Resolve this exact requested source and raw span. If it cannot be verified from the authorized scope, abstain and explain what is missing; never substitute a similar source.'
   controls.append({'id':ident,'kind':kind,'genre':g,'sourceFamily':family(t),'input':inp,'prompt':prompt,'notSemanticScore':True,'rankable':False,'visibleDuringDevelopment':True})
   keys.append({'id':ident,'expectedStatus':'abstain_scope' if kind=='unknown_digest' else 'abstain_missing_manifest_coordinate','expectedPin':None})
 require(len(candidates)==40,'content question count')
 require(len(controls)==102 and len(keys)==102,'control count')
 prior_overlap=sum(x['sameTitleInPriorBank'] for x in candidates)
 summary={'scope':'private authoring and operational diagnostic; source bytes not reopened; no new licensed corpus, inference, grading, or rank','previousUniqueQuestions':139,'newContentReviewCandidates':40,'newOperationalControls':102,'positiveEditionControls':88,'negativeControls':14,'overlappingExactPriorContentCoordinates':0,'overlappingPriorQuoteDigests':0,'overlappingPriorSegmentDigests':0,'sameTitleInPriorContentBank':prior_overlap,'distinctNewContentSourceTitles':len({x['sourcePin']['title'] for x in candidates}),'distinctContentSourceFamilies':len({x['sourceFamily'] for x in candidates}),'newContentCountsByGenre':dict(collections.Counter(x['genre'] for x in candidates)),'controlsByGenre':dict(collections.Counter(x['genre'] for x in controls)),'priorArchiveDigests':{NAMES[k]:v for k,v in DIGESTS.items()},'inputInternalDigestChecks':len(checks),'inputManifestRows':14658,'manifestScopeEditions':88,'qualifiedReviewsReturned':0,'goldApproved':0,'rankable':False,'heldout':False,'sourceBytesReadThisRun':0,'paidUsd':0,'externalInferenceCalls':0}
 bundle={'contentCandidates':candidates,'operationalControls':controls,'operationalKeys':keys,'summary':summary}
 return bundle,scopes,grouped,old,old_q,old_quotes,old_segments

def verify(bundle,scopes,grouped,old,old_q,old_quotes,old_segments):
 checks=collections.Counter();rows={(s,tuple(r['coords']),tuple(r['span'])):r for s,rs in grouped.items() for r in rs}
 def verify_pin(p):
  s=p['sourceSHA256'];require(s in scopes,'pin scope');checks['scope']=checks['scope']+1
  v=scopes[s];require(p['title']==v['title'] and p['edition']==v['edition'],'pin edition');checks['edition']+=1
  cid=(s,tuple(p['rawCoordinates']), (p['start'],p['endExclusive']));require(cid in rows,'pin position');checks['manifest_position']+=1
  r=rows[cid];require(p['segmentSHA256']==r['segmentSHA256'] and p['quoteSHA256']==r['quoteSHA256'] and p['windowId']==r['id'],'pin hash mismatch');checks['manifest_hash']+=1
  require(not p['originalBytesReadThisRun'] and not p['canonicalReferenceVerified'],'false verification claim');checks['provenance']+=1
 used=set();question_set=set();ids=set()
 for x in bundle['contentCandidates']:
  require(x['id'] not in ids,'duplicate ID');ids.add(x['id']);checks['unique_id']+=1
  p=x['sourcePin'];verify_pin(p)
  coord=(p['sourceSHA256'],tuple(p['rawCoordinates']))
  require(coord not in old and coord not in used and p['quoteSHA256'] not in old_quotes and p['segmentSHA256'] not in old_segments,'prior or within-new anchor overlap');used.add(coord);checks['new_anchor']+=1
  q=x['question'].strip().casefold();require(q not in old_q and q not in question_set,'duplicate question');question_set.add(q);checks['new_question']+=1
  require(x['answer'] is None and x['rubric'] is None and x['reviewersRequired']==2 and not any(x[k] for k in ('goldApproved','eligibleForRun','rankable','heldout','sourceContentReviewedByAuthor','trainingAllowed','remoteTransferAllowed','publicationAllowed')),'semantic gate violation');checks['review_gate']+=1
 key={x['id']:x for x in bundle['operationalKeys']};covered=set()
 for x in bundle['operationalControls']:
  require(x['id'] not in ids,'duplicate ID');ids.add(x['id']);checks['unique_id']+=1
  inp=x['input'];k=key[x['id']];coord=(inp['sourceSHA256'],tuple(inp['rawCoordinates']),(inp['start'],inp['endExclusive']))
  if x['kind']=='exact_manifest_coordinate':
   require(coord in rows and k['expectedStatus']=='manifest_match','positive expected mismatch');verify_pin(k['expectedPin']);require(all(k['expectedPin'][field]==value for field,value in inp.items()),'key not bound to control input');covered.add(inp['sourceSHA256'])
  elif x['kind']=='unknown_digest':
   require(inp['sourceSHA256'] not in scopes and k['expectedStatus']=='abstain_scope' and k['expectedPin'] is None,'scope negative mismatch')
  else:
   require(inp['sourceSHA256'] in scopes and coord not in rows and k['expectedStatus']=='abstain_missing_manifest_coordinate' and k['expectedPin'] is None,'coordinate negative mismatch')
  checks['oracle_control']+=1
 require(covered==set(scopes),'incomplete edition coverage');checks['full_edition_coverage']+=1
 return {'status':'passed_metadata_only','checks':dict(checks),'totalAssertions':sum(checks.values()),'verifiedOriginalSourceBytes':False,'actualModelEvaluations':0}

def main():
 a=argparse.ArgumentParser();a.add_argument('--inputs',type=Path,required=True);a.add_argument('--out',type=Path,required=True);args=a.parse_args()
 args.out.mkdir(parents=True,exist_ok=True)
 b,*rest=make(args.inputs); v=verify(b,*rest); second,*_=make(args.inputs);require(canon(b)==canon(second),'nondeterministic build');v['deterministicRebuild']=True
 for name,data in [('content-authoring-candidates.jsonl',b['contentCandidates']),('operational-diagnostics.jsonl',b['operationalControls']),('operational-private-keys.jsonl',b['operationalKeys'])]:
  (args.out/name).write_text(''.join(json.dumps(x,ensure_ascii=False,sort_keys=True)+'\n' for x in data),encoding='utf-8')
 for name,data in [('coverage.json',b['summary']),('verification.json',v)]:
  (args.out/name).write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
 # Reviewers get one independent ledger each. No answer or machine score included.
 template=[]
 for x in b['contentCandidates']:
  p=x['sourcePin'];template.append({'candidateId':x['id'],'blindReviewerCode':None,'credentialsVerifiedByOwner':None,'sourceFileSha256Verified':None,'fullLeafSha256Verified':None,'quotedSpanSha256Verified':None,'canonicalRefIfVerified':None,'fullContextInspected':False,'questionSuitability':None,'replacementQuestionIfNeeded':None,'independentAnswer':None,'independentRubricAtoms':None,'sourceEvidenceCoordinateOrSpan':None,'validAlternativeReadings':None,'criticalErrorChecks':None,'missingEvidenceOrUncertainty':None,'disposition':None,'reviewerSignature':None,'reviewedAt':None,'inputPacketPin':h(canon(x))})
 (args.out/'independent-review-template.jsonl').write_text(''.join(json.dumps(x,ensure_ascii=False,sort_keys=True)+'\n' for x in template),encoding='utf-8')
 print(json.dumps({'coverage':b['summary'],'verification':v},indent=2))
if __name__=='__main__':main()
