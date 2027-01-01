#!/usr/bin/env python3
"""Local-only retrieval candidates. Never a verified Torah answer or benchmark grade."""
import argparse, collections, hashlib, http.client, importlib.util, json, math, os, re, socket, stat, sys, threading, time, types, unicodedata, uuid
from pathlib import Path
PIN_INTAKE='6fd2488a15bcaf335fbd72a59c135e74e3864bb9231541f92ac08a7aa6337f5c'
PIN_WORKBENCH='66ceed9847b0365d92f4f6b318927baa9edd53cc2dc3be3282580c1d8b100a19'
MAX_JSON=8*1024*1024
DIM=1024
PROFILE='leviathan-bge-dense-v1-nfc-hebrew-marks-search-only-600-80'
MODELS={
 'embed':('BAAI/bge-m3','MIT'),
 'rerank':('BAAI/bge-reranker-v2-m3','Apache-2.0'),
 'ner':('Sefaria/berel-linker-ner','Apache-2.0')}
class Refused(ValueError):pass
def need(ok,msg):
    if not ok:raise Refused(msg)
def sha(b):return hashlib.sha256(b if isinstance(b,bytes) else b.encode('utf-8')).hexdigest()
def canon(v):return json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
def hashid(v):return type(v) is str and bool(re.fullmatch(r'[0-9a-f]{64}',v))
def pairs(xs):
    d={}
    for k,v in xs:need(k not in d,'duplicate JSON key');d[k]=v
    return d
def parse(b):return json.loads(b,object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(Refused('nonfinite JSON')))
def exact(o,keys):need(type(o) is dict and set(o)==set(keys.split()),'unexpected configuration shape')
def read(path,limit=MAX_JSON):
    p=Path(path).absolute();need(all(not x.is_symlink() for x in (p,*p.parents)),'symlink refused')
    fd=os.open(p,os.O_RDONLY|os.O_NONBLOCK|os.O_NOFOLLOW)
    with os.fdopen(fd,'rb') as f:
        s=os.fstat(f.fileno());need(stat.S_ISREG(s.st_mode) and s.st_size<=limit,'file refused')
        b=f.read(limit+1);need(len(b)==s.st_size,'file changed or oversize');return b
def pin_module(path,digest):
    raw=read(path);need(sha(raw)==digest,'previous locally authored dependency changed')
    mod=types.ModuleType('pinned_local_'+digest[:12]);mod.__file__=str(path)
    exec(compile(raw,str(path),'exec'),mod.__dict__);return mod
def norm(t):
    # NFC, remove Hebrew vocalization/cantillation combining marks for SEARCH ONLY; raw offsets/hashes untouched.
    t=unicodedata.normalize('NFC',t)
    return ''.join(c for c in t if not ('\u0591'<=c<='\u05c7' and unicodedata.category(c)=='Mn'))
def tokens(t):return re.findall(r'[^\W_]+',norm(t).casefold(),flags=re.UNICODE)
def text_query(q):
    need(type(q) is str and 1<=len(q.strip())<=1200 and '\0' not in q,'invalid query');return q
def coordinates(raw,c,base):
    for i in c:
        need(type(i) is int and type(raw) is list and base<=i<len(raw)+base,'raw coordinate mismatch');raw=raw[i-base]
    need(type(raw) is str,'source leaf mismatch');return raw
def point(meta):
    # Full pin included in payload and local revalidation; uuid derived for Qdrant API.
    return str(uuid.UUID(hashid_bytes(meta)[:32]))
def hashid_bytes(meta):return sha(canon(meta))
def window(source, title,edition,side,c,base,leaf,a,b,license_,fixture=False):
    need(0<=a<b<=len(leaf),'invalid window bounds')
    raw=leaf[a:b]
    need(bool(norm(raw).strip()),'empty normalized source window')
    m={'sourceSHA256':source,'coordinate':c,'coordinateBase':base,'span':[a,b],'segmentSHA256':sha(leaf),'quoteSHA256':sha(raw),'searchSHA256':sha(norm(raw)),'profile':PROFILE}
    return {'id':point(m),'payload':m,'title':title,'edition':edition,'side':side,'license':license_,'raw':raw,'view':norm(raw),'fixture':fixture}
def intake_windows(cfg,source):
    p=Path(cfg['intakeDir'])
    m=pin_module(p/'source_intake.py',PIN_INTAKE)
    item,qsha=m.candidate_from_queue(p/'rights_queue.json',source)
    key=m.key_file(cfg['key']);root=Path(cfg['store'])
    record=m.verify_store(item,qsha,key,False,root)
    need(record['localInferenceAllowed'] is True and record['actualByteVerified'] is True and record['operatorAttestedRights'] is True and record['fixture'] is False,'scope not available for real local inference')
    raw=m.safe_read(root/record['rawPath']);seg=m.safe_read(root/record['segmentsPath'])
    need(sha(raw)==source and sha(seg)==record['segmentsSHA256'],'verified input changed')
    j=m.parse(raw);s=m.parse(seg);out=[]
    for r in s['segments']:
        leaf=coordinates(j['text'],r['coordinate'],1)
        need(sha(leaf)==r['segmentSHA256'],'segment changed')
        for a in range(0,len(leaf),520):
            b=min(a+600,len(leaf))
            out.append(window(source,record['title'],record['edition'],record['side'],r['coordinate'],1,leaf,a,b,record['declaredLicense']))
            if b==len(leaf):break
            need(len(out)<=20000,'scope exceeds 20,000-window work bound')
    return out
def prior_windows(cfg,source):
    m=pin_module(Path(cfg['workbenchDir'])/'server.py',PIN_WORKBENCH)
    s=m.Sources(cfg['checkpoints'],cfg['rawDir'])
    need(source in s.scopes and s.scopes[source].get('privateLocalInferenceOnly') is True,'prior edition lacks explicit local inference scope')
    # Read exact bytes once; original workbench verifies edition and raw file digest.
    j=s.materialize(source);need(j is not None,'prior exact source bytes unavailable')
    meta=s.scopes[source];out=[]
    for ident in s.by_source[source]:
        r=s.rows[ident];leaf=coordinates(j,r['coords'],0);a,b=r['span']
        need(sha(leaf)==r['segmentSHA256'] and b<=len(leaf) and sha(leaf[a:b])==r['quoteSHA256'],'prior exact pin rejected')
        # preserve existing source windows and coordinates (no inferred canonical reference).
        out.append(window(source,meta['title'],meta['edition'],'hebrew',r['coords'],0,leaf,a,b,meta['declaredLicense']))
    return out
def corpus(cfg,selected):
    need(type(selected) is list and 1<=len(selected)<=8 and all(hashid(d) for d in selected) and len(set(selected))==len(selected),'explicit distinct source digest selection required')
    allw=[]
    for d in selected:
        group=intake_windows(cfg,d) if cfg['cohort']=='individual-intake' else prior_windows(cfg,d)
        need(group,'empty authorized source')
        allw.extend(group);need(len(allw)<=20000,'scope exceeds window bound')
    rows={w['id']:w for w in allw};need(len(rows)==len(allw),'duplicate point identity');return rows
def pid_start(pid):return int(Path(f'/proc/{pid}/stat').read_text().rsplit(')',1)[1].split()[19])
def file_sha(p):
    h=hashlib.sha256()
    with open(p,'rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
    return h.hexdigest()
def service_pin(s):
    need(sys.platform.startswith('linux') and type(s['port']) is int and 1024<=s['port']<=65535 and type(s['pid']) is int and s['pid']>0 and type(s['startTicks']) is int and hashid(s['exeSHA256']),'invalid service identity')
    pid=s['pid'];port=s['port'];need(pid_start(pid)==s['startTicks'] and file_sha(f'/proc/{pid}/exe')==s['exeSHA256'],'service PID/executable changed')
    rows=[]
    for name in ('tcp','tcp6'):
        for line in Path('/proc/net/'+name).read_text().splitlines()[1:]:
            a=line.split()
            if len(a)>9 and int(a[1].split(':')[1],16)==port and a[3]=='0A':rows.append((name,a))
    need(len(rows)==1 and rows[0][0]=='tcp' and rows[0][1][1].startswith('0100007F:'),'service is not exclusively literal IPv4 loopback')
    inode=rows[0][1][9];owned=False
    for f in Path(f'/proc/{pid}/fd').iterdir():
        try:owned=owned or os.readlink(f)==f'socket:[{inode}]'
        except FileNotFoundError:pass
    need(owned and pid_start(pid)==s['startTicks'],'service listener not owned by pinned PID')
def model_pin(m,kind):
    exact(m,'model license revision directory files')
    need((m['model'],m['license'])==MODELS[kind] and type(m['revision']) is str and bool(re.fullmatch('[0-9a-f]{40}',m['revision'])),'unapproved model family/license or unpinned revision')
    root=Path(m['directory']).absolute();need(root.is_dir() and all(not p.is_symlink() for p in (root,*root.parents)),'model directory rejected')
    need(type(m['files']) is dict and 'config.json' in m['files'] and any(x.endswith('.safetensors') for x in m['files']),'missing required model config/safetensors')
    found={}
    for p in root.rglob('*'):
        need(not p.is_symlink(),'model symlink refused')
        if p.is_dir():continue
        need(p.is_file() and p.suffix.lower() in {'.json','.safetensors','.txt','.md','.model','.spm'} or p.is_file() and p.name in {'LICENSE','NOTICE'},'unapproved executable/serialized model artifact')
        rel=str(p.relative_to(root));found[rel]=file_sha(p)
    need(found==m['files'] and all(hashid(x) for x in found.values()),'model file set or digest mismatch')
    return sha(canon({'model':m['model'],'license':m['license'],'revision':m['revision'],'files':found}))
class Local:
    def __init__(self,s):self.s=s
    def request(self,method,path,body=None,notfound=False):
        service_pin(self.s)
        need((method,path) in {('GET','/'),('GET','/info'),('POST','/embed'),('POST','/rerank')} or bool(re.fullmatch(r'/collections/leviathan_[0-9a-f]{32}(?:/points(?:\?wait=true|/query|/count))?',path)),'invalid route')
        data=None if body is None else canon(body);need(data is None or len(data)<=MAX_JSON,'request too large')
        con=http.client.HTTPConnection('127.0.0.1',self.s['port'],timeout=30);timer=None
        try:
            con.connect();sock=con.sock;need(sock.getpeername()[0]=='127.0.0.1','nonloopback peer')
            def stop():
                try:sock.shutdown(socket.SHUT_RDWR)
                except OSError:pass
            timer=threading.Timer(30,stop);timer.daemon=True;timer.start()
            con.request(method,path,data,{'Content-Type':'application/json','Accept':'application/json','Connection':'close'})
            rsp=con.getresponse()
            if rsp.status==404 and notfound:return None
            need(rsp.status==200 and rsp.getheader('Content-Type','').split(';')[0].lower()=='application/json' and rsp.getheader('Content-Encoding','identity')=='identity','service HTTP/format refused')
            blob=rsp.read(MAX_JSON+1);need(len(blob)<=MAX_JSON,'response too large');return parse(blob)
        finally:
            if timer:timer.cancel()
            con.close()
def vector(v):
    need(type(v) is list and len(v)==DIM and all(type(x) in (float,int) and math.isfinite(x) for x in v),'bad BGE vector')
    need(sum(x*x for x in v)>0 and math.isfinite(sum(x*x for x in v)),'zero/invalid vector');return v
class TEI:
    def __init__(self,cfg,kind):
        self.kind=kind;self.m=cfg['artifact'];self.pin=model_pin(self.m,kind);self.local=Local(cfg['service']);self.version=cfg['version']
    def meta(self):
        need(model_pin(self.m,self.kind)==self.pin,'local model artifacts changed')
        d=self.local.request('GET','/info')
        need(d.get('model_id')==str(Path(self.m['directory']).absolute()) and d.get('version')==self.version,'TEI model path or service version mismatch')
    def embed(self,t):
        need(self.kind=='embed' and type(t) is list and 1<=len(t)<=16,'embedding batch invalid')
        self.meta();r=self.local.request('POST','/embed',{'inputs':t,'truncate':False,'normalize':True})
        need(type(r) is list and len(r)==len(t),'embedding denominator mismatch');return [vector(v) for v in r]
    def rerank(self,q,t):
        need(self.kind=='rerank' and 1<=len(t)<=40,'rerank batch invalid')
        self.meta();r=self.local.request('POST','/rerank',{'query':q,'texts':t,'raw_scores':False,'truncate':False,'return_text':False})
        need(type(r) is list and len(r)==len(t),'rerank denominator mismatch');out={}
        for x in r:
            i=x['index'];v=x['score'];need(type(i) is int and 0<=i<len(t) and i not in out and type(v) in (float,int) and math.isfinite(v) and 0<=v<=1,'invalid rerank result');out[i]=v
        return out
def payload(w,profile):return w['payload']|{'indexProfileSHA256':profile}
class Qdrant:
    def __init__(self,cfg):self.local=Local(cfg['service']);self.version=cfg['version']
    def meta(self):need(self.local.request('GET','/').get('version')==self.version,'Qdrant version mismatch')
    def index(self,collection,rows,embed,profile):
        self.meta();path='/collections/'+collection
        need(self.local.request('GET',path,notfound=True) is None,'collection already exists; never overwrite')
        need(self.local.request('PUT',path,{'vectors':{'size':DIM,'distance':'Cosine'}}).get('result') is True,'collection creation failed')
        ws=list(rows.values())
        for a in range(0,len(ws),16):
            batch=ws[a:a+16];vecs=embed.embed([w['view'] for w in batch])
            pts=[{'id':w['id'],'vector':v,'payload':payload(w,profile)} for w,v in zip(batch,vecs)]
            r=self.local.request('PUT',path+'/points?wait=true',{'points':pts})
            need(r.get('status')=='ok' and r['result'].get('status')=='completed','upsert not completed')
        self.count(collection,len(ws),sorted({w['payload']['sourceSHA256'] for w in ws}),profile)
        return len(ws)
    def count(self,collection,n,selected,profile):
        f={'must':[{'key':'sourceSHA256','match':{'any':selected}},{'key':'indexProfileSHA256','match':{'value':profile}}]}
        for body in ({'exact':True},{'exact':True,'filter':f}):
            r=self.local.request('POST','/collections/'+collection+'/points/count',body)
            need(r.get('status')=='ok' and type(r['result']['count']) is int and r['result']['count']==n,'index incomplete or contaminated')
    def query(self,collection,rows,query_vector,selected,profile,limit):
        self.meta();self.count(collection,len(rows),selected,profile);body={'query':query_vector,'filter':{'must':[{'key':'sourceSHA256','match':{'any':selected}},{'key':'indexProfileSHA256','match':{'value':profile}}]},'limit':limit,'with_payload':True,'with_vector':False}
        r=self.local.request('POST','/collections/'+collection+'/points/query',body);need(r.get('status')=='ok','Qdrant query failed')
        result=r['result']['points'];need(type(result) is list and len(result)<=limit,'invalid Qdrant result count')
        out={}
        for x in result:
            i=x['id'];v=x['score'];need(type(i) is str and i in rows and i not in out and rows[i]['payload']['sourceSHA256'] in selected and x['payload']==payload(rows[i],profile),'unrecognized/out-of-scope/stale Qdrant point')
            need(type(v) in (int,float) and math.isfinite(v) and -1.0001<=v<=1.0001,'invalid cosine score');out[i]=v
        return out
def order(scores):return sorted(scores,key=lambda k:(-scores[k],k))
def lexical(rows,q):
    qt=set(tokens(q));out={}
    for id,w in rows.items():
        ts=collections.Counter(tokens(w['view']));score=sum(min(3,ts[t]) for t in qt)
        if score:out[id]=score
    return out
def fuse(lanes):
    out=collections.defaultdict(float)
    for lane in lanes:
        for i,id in enumerate(lane,1):out[id]+=1/(60+i)
    return dict(out)
def citation_candidates(raw,entities,rows):
    # BEREL's named entities are hypotheses. Exact title substring matches only; no canonical folio guess.
    need(type(entities) is list and len(entities)<=200,'malformed NER output')
    out=[]
    for x in entities:
        label=x.get('entity_group');a=x.get('start');b=x.get('end');score=x.get('score')
        need(label in ('מקור','בן-אדם') and type(a) is int and type(b) is int and 0<=a<b<=len(raw) and type(score) in (float,int) and math.isfinite(score) and 0<=score<=1,'invalid NER span')
        mention=raw[a:b];matched={}
        if label=='מקור':
            for w in rows.values():
                title=tokens(w['title']);m=tokens(mention)
                if title and len(m)>=len(title) and any(m[i:i+len(title)]==title for i in range(len(m)-len(title)+1)):
                    matched[w['payload']['sourceSHA256']]={'title':w['title'],'edition':w['edition'],'sourceSHA256':w['payload']['sourceSHA256']}
        out.append({'label':label,'rawSpan':[a,b],'rawMentionSHA256':sha(mention),'nerScore':float(score),'candidateEditions':sorted(matched.values(),key=lambda x:x['sourceSHA256']),'status':'person-not-source' if label!='מקור' else 'unresolved' if not matched else 'ambiguous-editions' if len(matched)>1 else 'one-title-hypothesis-only','canonicalReferenceVerified':False,'claimSupported':False})
    return out
def berel(cfg,raw,rows):
    need(any('\u05d0'<=x<='\u05ea' for x in raw),'BEREL Hebrew citation lane requires Hebrew letters')
    model_pin(cfg,'ner')
    # No download, dynamic remote code or pickle. Installed dependencies must be trusted by operator.
    for k in ('HF_HUB_OFFLINE','TRANSFORMERS_OFFLINE','HF_DATASETS_OFFLINE','HF_HUB_DISABLE_TELEMETRY'):os.environ[k]='1'
    from transformers import AutoTokenizer,AutoModelForTokenClassification,pipeline
    directory=str(Path(cfg['directory']).absolute())
    tok=AutoTokenizer.from_pretrained(directory,local_files_only=True,trust_remote_code=False,use_fast=True)
    mod=AutoModelForTokenClassification.from_pretrained(directory,local_files_only=True,trust_remote_code=False,use_safetensors=True)
    n=pipeline('ner',model=mod,tokenizer=tok,aggregation_strategy='first',stride=128,device=-1)
    parsed=[{'entity_group':x['entity_group'],'start':int(x['start']),'end':int(x['end']),'score':float(x['score'])} for x in n(raw)]
    return citation_candidates(raw,parsed,rows)
def manifest_profile(rows,selected,emb_pin,embed_version,embed_runtime):
    return sha(canon({'window-profile':PROFILE,'selected':sorted(selected),'windowPins':sorted((i,w['payload']) for i,w in rows.items()),'embedding-artifact':emb_pin,'embedding-version':embed_version,'embedding-executable':embed_runtime}))
def result(rows,selected,q,scores,limit,profile,provenance,ners):
    ranked=order(scores['rerank'] if scores.get('rerank') is not None else scores['fusion'])[:limit]
    return {'schema':'leviathan-local-retrieval-candidates-v1','querySHA256':sha(q),'selectedSourceSHA256':selected,'profileSHA256':profile,'provenance':provenance,'fixture':any(w['fixture'] for w in rows.values()),'rankable':False,'goldApproved':False,'answer':None,'claimSupported':False,'candidateRelevanceReviewed':False,'lanes':{k:[{'id':i,'score':sc[i]} for i in order(sc)] for k,sc in scores.items() if sc is not None},'candidates':[{'id':i,'title':rows[i]['title'],'edition':rows[i]['edition'],'license':rows[i]['license'],'pin':rows[i]['payload'],'canonicalReferenceVerified':False} for i in ranked],'nerCandidates':ners}
def validate_cfg(c):
    exact(c,'privateOfflineAttested cohort sourceConfig embed qdrant rerank ner')
    need(c['privateOfflineAttested'] is True and c['cohort'] in ('individual-intake','prior-88'),'private offline operator attestation and exact cohort required')
    exact(c['sourceConfig'],'intakeDir store key' if c['cohort']=='individual-intake' else 'workbenchDir checkpoints rawDir')
    for k in ('embed','qdrant','rerank'):
        x=c[k]
        if k=='rerank' and x is None:continue
        exact(x,'service version' if k=='qdrant' else 'service version artifact');exact(x['service'],'port pid startTicks exeSHA256')
        need(type(x['version']) is str and len(x['version'])<100,'missing service version')
    if c['ner'] is not None:exact(c['ner'],'model license revision directory files')
    return c
def execute(c,selected,action,collection=None,q=None,mode='hybrid',limit=10):
    c=validate_cfg(c);rows=corpus(c['sourceConfig']|{'cohort':c['cohort']},selected)
    # Always run from fresh verified raw material; data can never come from database payload or model response.
    need(all(w['fixture'] is False for w in rows.values()),'fictional records cannot enter real indexing or inference')
    emb=TEI(c['embed'],'embed');p=manifest_profile(rows,selected,emb.pin,emb.version,c['embed']['service']['exeSHA256']);db=Qdrant(c['qdrant'])
    expected='leviathan_'+p[:32]
    if action=='index':
        need(collection is None,'collection name is auto-generated');count=db.index(expected,rows,emb,p)
        return {'collection':expected,'profileSHA256':p,'selectedSourceSHA256':selected,'indexed':count,'rankable':False,'goldApproved':False}
    need(collection==expected,'collection does not match exact scope/model/window profile');need(type(limit) is int and 1<=limit<=20 and mode in ('lexical','dense','hybrid'),'invalid lane/limit')
    q=text_query(q);depth=40;lex=lexical(rows,q) if mode!='dense' else {};dense=db.query(collection,rows,emb.embed([norm(q)])[0],selected,p,depth) if mode!='lexical' else {}
    lex=dict((i,lex[i]) for i in order(lex)[:depth]);scores={'lexical':lex,'dense':dense,'fusion':fuse([order(lex),order(dense)]),'rerank':None}
    ranked=order(scores['fusion'])[:depth]
    prov={'embeddingArtifactSHA256':emb.pin,'embeddingRuntimeVersion':emb.version,'embeddingRuntimeSHA256':c['embed']['service']['exeSHA256'],'qdrantVersion':db.version,'qdrantRuntimeSHA256':c['qdrant']['service']['exeSHA256'],'mode':mode,'candidateDepth':depth,'windowProfile':PROFILE,'rerankerArtifactSHA256':None,'nerModelArtifactSHA256':None}
    if ranked and c['rerank']:
        rank=TEI(c['rerank'],'rerank');v=rank.rerank(norm(q),[rows[i]['view'] for i in ranked]);scores['rerank']={ranked[k]:n for k,n in v.items()};prov['rerankerArtifactSHA256']=rank.pin;prov['rerankerRuntimeVersion']=rank.version;prov['rerankerRuntimeSHA256']=c['rerank']['service']['exeSHA256']
    ners=None
    if c['ner'] and any('\u05d0'<=x<='\u05ea' for x in q):
        ners=berel(c['ner'],q,rows);prov['nerModelArtifactSHA256']=model_pin(c['ner'],'ner')
    return result(rows,selected,q,scores,limit,p,prov,ners)
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--config',required=True);p.add_argument('--source-sha',action='append',required=True)
    s=p.add_subparsers(dest='cmd',required=True);i=s.add_parser('index');i.add_argument('--confirm-private-index',action='store_true')
    q=s.add_parser('search');q.add_argument('--collection',required=True);q.add_argument('--query',required=True);q.add_argument('--mode',choices=['lexical','dense','hybrid'],default='hybrid');q.add_argument('--limit',type=int,default=10)
    a=p.parse_args();need(a.cmd!='index' or a.confirm_private_index,'explicit private index confirmation required')
    c=parse(read(a.config));r=execute(c,a.source_sha,a.cmd,getattr(a,'collection',None),getattr(a,'query',None),getattr(a,'mode','hybrid'),getattr(a,'limit',10));print(json.dumps(r,indent=2,ensure_ascii=False))
if __name__=='__main__':
    try:main()
    except (Refused,ValueError,KeyError,TypeError,OSError,ImportError,http.client.HTTPException) as e:
        print('Retrieval refused; inspect private configuration and exact source/service pins. No result emitted.',file=sys.stderr);sys.exit(2)
