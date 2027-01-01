"""Offline reproducible checkpoint intake. No inference, no network, no rank or source export."""
import argparse, ast, contextlib, hashlib, html, json, math, re, struct, sys, zipfile
from pathlib import Path, PurePosixPath

ROOT=Path(__file__).resolve().parent
def private_qa_notes():
    import os
    root=os.environ.get("IYUN_PRIVATE_DATA")
    if not root:return []
    path=Path(root)/"historical-nonexpert-qa-notes.json"
    if not path.is_file() or path.is_symlink():return []
    raw=path.read_bytes()
    require(sha(raw)=="7ba48f7da7c4ed0416671b7937ce6506a67d8d049ab0e36c35f047657f7d898a","historical private QA notes differ from pinned input")
    return load_json(raw)

class Invalid(ValueError): pass
def require(condition,message):
    if not condition: raise Invalid(message)
def sha(data): return hashlib.sha256(data).hexdigest()
def file_sha(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda:f.read(1024**2),b""): h.update(block)
    return h.hexdigest()
def digest(x): return isinstance(x,str) and re.fullmatch(r"[0-9a-f]{64}",x) is not None
def integer(x): return type(x) is int and x>=0
def pairs(items):
    out={}
    for key,value in items:
        require(key not in out,"duplicate JSON key")
        out[key]=value
    return out
def load_json(data):
    return json.loads(data,object_pairs_hook=pairs,parse_constant=lambda _: (_ for _ in ()).throw(Invalid("nonfinite JSON")))
def canonical(o): return json.dumps(o,sort_keys=True,separators=(",",":"),ensure_ascii=False,allow_nan=False).encode()
def dump(o,path): path.write_bytes(json.dumps(o,indent=2,ensure_ascii=False,allow_nan=False).encode()+b"\n")
def readonly_report(r):
    require(type(r) is dict and r.get("goldApproved") == 0 and type(r.get("goldApproved")) is int and r.get("rankable") is False and r.get("paidUsd")==0,"self-promotion, spend or unexpected report")
    return r
def test_count(log):
    s=log.decode()
    matches=re.findall(r"^Ran (\d+) tests? in .*\n\nOK\s*$",s,re.M)
    require(len(matches)==1 and "FAILED" not in s and "(skipped=" not in s,"test log incomplete or failed")
    return int(matches[0])

class VerifiedArchives:
    def __init__(self,directory,pins):
        self.dir=Path(directory)
        self.pins=pins
        self.stack=contextlib.ExitStack()
        self.archives={}
        self.provenance=[]
    def __enter__(self):
        try:
            for p in self.pins:
                path=self.dir/p['name']
                require(path.is_file() and path.stat().st_size==p['bytes'] and file_sha(path)==p['sha256'],"archive pin mismatch: "+p['name'])
                z=self.stack.enter_context(zipfile.ZipFile(path))
                names=z.namelist()
                require(len(names)==len(set(names)),"duplicate archive member")
                require(all(n and not n.startswith("/") and "\\" not in n and ".." not in PurePosixPath(n).parts for n in names),"unsafe archive member")
                require(z.testzip() is None,"archive CRC failed")
                self.archives[p['name']]=z
                members_verified=0
                if 'SHA256SUMS' in names:
                    lines=z.read('SHA256SUMS').decode().splitlines()
                    manifest={}
                    for line in lines:
                        h,n=line.split('  ',1)
                        require(digest(h) and n not in manifest,"bad member manifest")
                        manifest[n]=h
                    require(set(manifest)==set(names)-{'SHA256SUMS'},"member manifest coverage mismatch")
                    for n,h in manifest.items(): require(sha(z.read(n))==h,"member digest mismatch")
                    members_verified=len(manifest)
                else:
                    paths=[n for n in names if n.endswith('/artifact-manifest.json')]
                    require(len(paths)<=1,"ambiguous manifest")
                    if paths:
                        m=load_json(z.read(paths[0]))['files']
                        prefix=paths[0].rsplit('/',1)[0]+'/'
                        ms={prefix+r['path']:r for r in m}
                        require(len(ms)==len(m) and set(ms)==set(names)-set(paths),"artifact manifest coverage mismatch")
                        for n,r in ms.items():
                            b=z.read(n);require(len(b)==r['bytes'] and sha(b)==r['sha256'],"artifact digest mismatch")
                        members_verified=len(ms)
                self.provenance.append({**p,"archive_verified":True,"member_digests_verified":members_verified,"crc_members":len(names)})
            return self
        except BaseException:
            self.stack.close()
            raise
    def __exit__(self,*args): self.stack.close()
    def member(self,fragment,member):
        keys=[k for k in self.archives if fragment in k]
        require(len(keys)==1,"archive fragment is ambiguous or absent")
        z=self.archives[keys[0]]
        require(member in z.namelist(),"required member absent")
        return z.read(member)
    def obj(self,*args): return load_json(self.member(*args))

def vector_rows(data,manifest,allow):
    # Only little-endian float32 two-dimensional NPY, never pickle or object arrays.
    require(data[:8]==b'\x93NUMPY\x01\x00',"unsupported NPY encoding")
    hlen=struct.unpack('<H',data[8:10])[0]
    header=ast.literal_eval(data[10:10+hlen].decode('ascii'))
    require(header=={'descr':'<f4','fortran_order':False,'shape':(len(manifest),384)},"unexpected NPY shape/type")
    raw=memoryview(data)[10+hlen:]
    require(len(raw)==len(manifest)*384*4,"NPY trailing/missing bytes")
    ids=set(); sources=set(); rejected=0
    for i,r in enumerate(manifest):
        require(r['ordinal']==i and r['id'] not in ids,"repeated or misordered vector row")
        require(r['sourceSHA256'] in allow and all(digest(r.get(k)) for k in ('segmentSHA256','quoteSHA256','searchViewSHA256')),"unapproved or malformed source row")
        ids.add(r['id']);sources.add(r['sourceSHA256'])
        row=raw[i*1536:(i+1)*1536]
        fs=struct.unpack('<384f',row)
        require(all(math.isfinite(x) for x in fs),"nonfinite vector")
        if r['encoded'] is True:
            require(sha(row)==r['vectorSHA256'] and abs(math.fsum(x*x for x in fs)-1)<2e-5 and integer(r['tokenCount']) and r['tokenCount']>0,"encoded row integrity")
        else:
            require(r['encoded'] is False and r['tokenCount']==0 and r['vectorSHA256'] is None and not any(fs),"rejected row must not masquerade as an embedding")
            rejected+=1
    return {'rows':len(manifest),'encoded':len(manifest)-rejected,'rejected':rejected,'ids':ids,'sources':sources}

def lane_map(report,allow_supplied=False):
    rows={}
    for r in report['results']:
        lane=(r['case'],r['language'])
        require(lane not in rows,"duplicate query lane")
        if lane[1] in ('en','he'):require(digest(r['querySHA256']),"missing query digest")
        else:require(allow_supplied and lane[1]=='en-plus-supplied-draft-hebrew',"invalid query lane")
        rows[lane]=r
    require(len({case for case,lang in rows})==6 and all((case,l) in rows for case,lang in rows for l in ('en','he')),"unpaired query lane")
    return rows

def metric(name,rows,key):
    vals=[]
    for r in rows:
        v=r[key]; rank=v['rankFirstCandidateAnchor']; total=v['totalDraftAnchors']; hits=v['anchorsTop5']
        require(rank is None or (integer(rank) and 0<rank<=v['rankedCount']),"invalid candidate rank")
        require(integer(hits) and integer(total) and 0<=hits<=total and total>0,"invalid anchor count")
        require(bool(rank is not None and rank<=5)==bool(hits),"first-hit/candidate-anchor mismatch")
        vals.append((rank,hits,total))
    return {'lane':name,'queries':len(vals),'hit_at_5':sum(rank is not None and rank<=5 for rank,_,_ in vals),
            'candidate_anchors_in_top_5':sum(hits for _,hits,_ in vals),'candidate_anchor_occurrences':sum(total for _,_,total in vals)}

def aggregate(a):
    pd=lambda n:readonly_report(a.obj('Authorized-Local',n))
    cat=lambda n:readonly_report(a.obj('88-Edition',n))
    p=pd('actual-pd-retrieval-report.json'); c=cat('catalog-source-scope-report.json')
    # Each source is distinct exact artifact bytes, not an edition-title heuristic.
    require(len(p['scopes'])==2 and p['sourceApprovedForLocalDevelopment']==2 and len(c['sources'])==86 and c['totalSources']==86 and c['originalSourceManifestUnchanged'] is True,"scope mismatch")
    scopes={}
    for r in p['scopes']+c['sources']:
        k=r['sourceSHA256']
        require(digest(k) and k not in scopes and r['declaredLicense']=='Public Domain' and r['goldApproved'] is False and r['rankable'] is False,"invalid source scope")
        if r in p['scopes']:
            require(r['privateLocalInferenceOnly'] is True and all(r[k] is False for k in ('training','remoteTransfer','publication')),"base scope escalation")
        else:
            require(r['privateLocalDevelopmentOnly'] is True and all(r[k] is False for k in ('trainingAllowed','remoteTransferAllowed','publicationAllowed')),"catalog scope escalation")
        scopes[k]=r
    full=cat('extended-dense-catalog-report.json'); check=cat('extended-dense-verification.json')
    require(full['scopeCount']==88 and full['baseScopeCount']==2 and full['newScopeCount']==86 and full['officialRuntimeParityVerified'] is False,"scope count or parity conflict")
    require({r['sourceSHA256'] for r in full['newScopes']}=={r['sourceSHA256'] for r in c['sources']},"scope sets differ")
    # verify original cached matrix and row hashes independently, no model run
    sets=[]
    for frag,prefix,pinlabel,items in [('Full-Local','full-dense','base',p['scopes']),('88-Edition','catalog-dense','new',c['sources'])]:
        vec=a.member(frag,prefix+'-vectors.npy')
        m=a.member(frag,prefix+'-window-manifest.json')
        require(sha(vec)==full[pinlabel+'VectorFileSHA256'] and sha(m)==full[pinlabel+'ManifestFileSHA256'],"cross-archive matrix pin mismatch")
        rows=vector_rows(vec,load_json(m),{r['sourceSHA256'] for r in items})
        require(rows['sources']=={r['sourceSHA256'] for r in items},"scope absent from matrix")
        sets.append(rows)
    b,n=sets
    require(not b['ids']&n['ids'],"duplicate base/increment window ID")
    windows={k:b[k]+n[k] for k in ('rows','encoded','rejected')}
    require(windows['rows']==full['totalWindows']==check['sourceWindowsVerified'] and windows['encoded']==full['totalEncodedWindows']==check['encodedRowsVerified'] and windows['rejected']==full['totalRejectedWindows']==check['rejectedRowsVerified'],"matrix counts do not reconcile")
    require(check['sourceScopesVerified']==len(scopes),"verified source count differs")
    require(full['newWindows']==n['rows'] and full['newEncodedWindows']==n['encoded'],"increment counts differ")

    morph=cat('morphology-full-ablation-report.json'); fus=cat('fusion-full-scope-report.json')
    lanes=lane_map(full); ml=lane_map(morph,True); fl=lane_map(fus,True)
    require(len(lanes)==12 and len(ml)==len(fl)==18 and set(ml)==set(fl),"condition counts")
    for k,r in lanes.items():
        require(r['querySHA256']==ml[k]['querySHA256']==fl[k]['querySHA256'],"query byte mismatch")
        require(len({r[x]['totalDraftAnchors'] for x in ('fullLexical','fullDense','fullHybrid','titleHintHybrid')}|{ml[k][x]['totalDraftAnchors'] for x in ('literal','stem','charTrigram')}|{fl[k]['equalRRF']['totalDraftAnchors']})==1,"anchor denominator differs")
    reproduced={(r['case'],r['language']) for r in check['queryLanesReproduced'] if r['top5Reproduced'] is True}
    require(reproduced==set(lanes) and len(check['queryLanesReproduced'])==12,"query reproduction mismatch")
    native=list(lanes.values())
    nat_m=[ml[k] for k in lanes];nat_f=[fl[k] for k in lanes]
    metrics=[metric(label,native,key) for label,key in [('Literal BM25','fullLexical'),('E5 dense','fullDense'),('Hybrid','fullHybrid'),('Title-hint hybrid','titleHintHybrid')]]
    metrics += [metric('Character trigram BM25',nat_m,'charTrigram'),metric('Equal RRF: dense + three lexical views',nat_f,'equalRRF')]
    supplied=metric('English + supplied draft Hebrew', [r for k,r in fl.items() if k[1]=='en-plus-supplied-draft-hebrew'],'equalRRF')
    require(all(m['queries']==12 and m['candidate_anchor_occurrences']==34 for m in metrics),"native denominator mismatch")
    require(supplied['queries']==6 and supplied['candidate_anchor_occurrences']==17,"assisted denominator mismatch")

    g=pd('actual-pd-qwen-report.json'); h=pd('actual-pd-marker-assisted-report.json')
    gate=a.obj('Authorized-Local','release-gate-result.json')
    require(all(gate[k] is False for k in ('publishAllowed','trainAllowed','remoteTransferAllowed','productionGenerationAllowed','benchmarkRankingAllowed')) and gate['approvedIndependentGold']==0,"release self-promotion")
    require(g['actualLocalCalls']==g['attempts']==len(g['results'])==2 and h['localCalls']==len(h['results'])==2,"local attempt count mismatch")
    require(g['artifactProof']==h['modelArtifactProof'] and g['officialRuntimeParityVerified'] is False and g['semanticScores'] is None,"runtime parity/score conflict")
    model=g['artifactProof']
    require(model['loadedExecutableCode'] is False and model['pickleLoaded'] is False,"unsafe model path")
    model_files={name:{'sha256':r['sha256'],'bytes':r['bytes']} for name,r in model['files'].items()}
    require(set(model_files)=={'model.safetensors','config.json','tokenizer.json','tokenizer_config.json','LICENSE'} and all(digest(f['sha256']) and integer(f['bytes']) and f['bytes']>0 for f in model_files.values()),'incomplete immutable model artifact proof')
    gate_decisions={(r['case'],r['condition']):r for r in gate['decisions']}
    require(len(gate['decisions'])==len(gate_decisions)==4,"invalid gate results")
    attempts=[]
    plan=[]
    cases={r['case']:r['sourceSHA256'] for r in p['scopes']}
    for condition,doc,countfield,stopfield in [('oracle',g,'generatedTokens','finish'),('oracle-plus-marker',h,'resultTokens','stop')]:
        require({r['case'] for r in doc['results']}==set(cases),"missing or duplicated generation case")
        for r in doc['results']:
            c=r['case']
            reasons=gate_decisions[(c,condition)]
            require(reasons['status']=='quarantine' and len(reasons['reasons'])>=3,"historical generation must remain quarantined")
            require(digest(r['promptSHA256']) and integer(r['promptTokens']) and r['promptTokens']>0 and integer(r[countfield]) and len(r['generatedIDs'])==r[countfield] and all(integer(i) for i in r['generatedIDs']),"invalid generation telemetry")
            require(isinstance(r.get('rawAnswer'),str) and r[stopfield] in ('length','stop'),"unexpected generation outcome")
            if condition=='oracle':
                require(len(r['evidence'])==3 and {e['sourceSHA256'] for e in r['evidence']}=={cases[c]},"historical source mismatch")
            attempts.append({'case':c,'condition':condition,'status':'quarantined','finish':r[stopfield],
                             'prompt_sha256':r['promptSHA256'],'output_sha256':sha(r['rawAnswer'].encode()),
                             'source_sha256':cases[c],'input_tokens_reported':r['promptTokens'],'output_tokens_reported':r[countfield],
                             'seconds_reported':r['seconds'],'quarantine_reasons':reasons['reasons']})
            plan.append({'slot':c+':'+condition+':1','case':c,'condition':condition,'repeat':1,'source_sha256':cases[c],'prompt_sha256':r['promptSHA256']})
    # Actual model calls on fictional prompts must not be counted as fixture/software checks.
    old=a.obj('Actual-Local','iyun-local-native-runner/qwen-actual-synthetic-report.json')
    small=a.obj('Multilingual-Runtime','qwen15-actual-synthetic-report.json')
    compact=readonly_report(a.obj('Multilingual-Runtime','compact-citation-trial-report.json'))
    for r in (old,small):
        require(r['actualPinnedWeightsExecuted'] is True and r['rankable'] is False and r['realTorahDataSent'] is False and r['actualRemoteProviderCalls']==r['paidUsd']==0,"unexpected fictional report")
        require(r['localModelCalls']==1+len(r['nativeObservations'])==3,"fictional call count")
    require(compact['localModelCalls']==len(compact['variants'])==2 and compact['remoteCalls']==0 and compact['modelFacingTorah'] is False,"compact fixture count")
    fictional_calls=old['localModelCalls']+small['localModelCalls']+compact['localModelCalls']
    review=a.obj('139-Question','iyunbench-review-extension/review-readiness.json')
    require(review['actualGoldApproved']==review['expertGoldApproved']==0 and review['modelFacingQuestions']==0,"old draft gold was unexpectedly promoted")

    # Derive all 622 historical observed software checks from the stage reports (no double-counted reruns).
    joint=a.obj('139-Question','iyunbench-review-extension/regression/joint-suite-results.json')
    require(all(s['exitCode']==0 and s['skipped']==0 and s['status']=='passed' for s in joint['suites']),"historical suite failed")
    original=sum(s['observedTestCount'] for s in joint['suites'])
    require(original==joint['passedTests'],"historical suite total mismatch")
    specs=[('Local model checkpoint','Actual-Local',['iyun-local-native-runner/all-tests.txt']),
        ('Recovery checkpoint','Recovery-and-Retrieval',['new-tests.txt']),
        ('Multilingual extension','Multilingual-Runtime',['hebrew-e5-tests.txt','e5-abstention-tests.txt','qwen15-protocol-tests.txt','compact-citations-tests.txt','fetch-pinned-data-tests.txt']),
        ('Authorized pilot','Authorized-Local',['pd-tests.txt','full-tests.txt','release-tests.txt']),
        ('Base dense integrity','Full-Local',['full-dense-integrity-tests.txt']),
        ('Expanded retrieval','88-Edition',['catalog-scope-tests.txt','provisional-target-tests.txt','morphology-tests.txt','cleared-lookup-tests.txt'])]
    checks=[{'stage':'Prior software suites','observed':original}]
    for title,frag,files in specs:
        checks.append({'stage':title,'observed':sum(test_count(a.member(frag,f)) for f in files)})
    total=sum(x['observed'] for x in checks)
    require(total==622,"historical aggregate changed")
    return {'schema':'iyunbench-private-evidence-v1','as_of':'2027-01-01','status':'PRIVATE DEVELOPMENT ONLY','rankable':False,'semantic_scores':None,
      'release':{'benchmark_ranking':False,'production_generation':False,'publication':False,'external_transfer':False,'training':False,'paid_calls':False},
      'provenance':a.provenance,'review':{'draft_questions':review['questions'],'draft_claims':review['draftClaims'],'exact_anchors':review['exactAnchorsVerified'],'original_edition_scopes':review['sourceEditionScopes'],'scope_holds':review['scopeReviewHolds'],'benchmark_eligible':0,'approved_gold':0,'independent_review_receipts_verified':0,'holdout_sealed':False,'note':'Legacy review bank counts; later local scope is separate. No qualified review return evidenced in these source archives.'},
      'scope':{'local_only_editions':len(scopes),**windows,'new_local_only_editions':86,'verified_vector_cache_rows':windows['rows'],'raw_source_reverification':'Historical report records exact-source verification; this intake checks archive, scope and vector bytes, not raw source again.'},
      'retrieval':{'visible_cases':6,'query_variants':12,'candidate_claims':17,'native_metrics':metrics,'assisted_metric':supplied,'historical_dense_query_lanes_reproduced':len(reproduced),'qualification':'Candidate-anchor recovery; unreviewed, development-visible; not gold relevance or accuracy.'},
      'generation':{'historical_local_fictional_calls':fictional_calls,'historical_local_torah_attempts':len(attempts),'historical_local_torah_quarantined':len(attempts),'historical_local_torah_completed_stop':sum(r['finish']=='stop' for r in attempts),'historical_local_torah_truncated':sum(r['finish']=='length' for r in attempts),'attempts':attempts,'model_label':'Qwen/Qwen2.5-1.5B-Instruct','model_revision':model['revision'],'model_sha256':model['files']['model.safetensors']['sha256'],'model_files':model_files,'runtime_parity_verified':False,'tokens_are_experimental_runtime_counts':True,'local_unreviewed_generation_plan':plan,'paid_usd_reported':0,'historical_nonexpert_qa_notes':private_qa_notes()},
      'software':{'historical_observed_checks':total,'stages':checks,'distinct_model_trials':False,'note':'Historical observed software checks; not guaranteed unique tests and not model scores.'},
      'blockers':['Two independent qualified Torah reviewers and documented adjudication','Separately sealed holdout with independent gold and relevance judgments','Trusted official local runtime/tokenizer parity','Adequate source discovery, citation entailment and answer quality','New local model artifacts must be rights-verified and trusted before testing'],
      'scope_note':'Private local rights apply to exact editions only; no paid calls, no remote testing, no training or publication.'}
