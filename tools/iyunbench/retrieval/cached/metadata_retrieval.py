"""Private derived-cache retrieval: no raw text, canonical citations, or answer generation."""
import argparse, hashlib, io, json, re, zipfile
from collections import defaultdict
from pathlib import Path
import numpy as np

FILES = {
    'base': 'IyunBench-Leviathan-Full-Local-Dense-Index.zip',
    'catalog': 'IyunBench-Leviathan-88-Edition-Local-Semantic-Index.zip',
    'pilot': 'IyunBench-Leviathan-Authorized-Local-Torah-Pilot.zip',
}
PINS = {
    'catalog-source-scope-report.json': '77c564c1d8880fa9a42ef82094f87f08a2b3be011a2bfdd87171f75d8dfda0bb',
    'extended-dense-catalog-report.json': '59edf97e4dccf51c444238eb3662e847bc3a9118d59425af3fe16d5291f289e9',
    'fusion-full-scope-report.json': '6193a2462021717a115d512ef73d92b747ce789d5190934d63808d9d8cc70ae7',
    'morphology-full-ablation-report.json': 'bbf72e0a09497cbba90f66f068376cd0195049a49d906c80d3b8c57ea3846433',
    'actual-pd-retrieval-report.json': 'fca6ae61fb3458f622341c9a2f30ebffff02fad644e6b2622eaf3b07d632535c',
    'full-dense-vectors.npy': '145f692ab5765f4a67c19525cf1e1e009a6d40a70d11afd2881d0ef8a8924191',
    'full-dense-window-manifest.json': 'bed22805273be87d7d971b7030becb984d25e6fab4c8f4d80a11ad8ed00a92d0',
    'catalog-dense-vectors.npy': '9e63f6b5af932cd05f36389d990845ce66269703bf8aff8b2d7038c4bfcce505',
    'catalog-dense-window-manifest.json': '1e082acafd5a38a359c9eca5d4a14bf447829dbf8b425e795430719f6e18af7d',
    'full-dense-report.json': '7265d1f6ee2e441d3e06e0886d9310e3a92e3d7571053c874fd69d6bf4e8c5c4',
}
def sha(value): return hashlib.sha256(value).hexdigest()
def require(condition, message):
    if not condition: raise ValueError(message)
def checkhash(v): return type(v) is str and re.fullmatch('[a-f0-9]{64}', v) is not None
def read_members(path, needed):
    """Read only named, hash-pinned members. No archive extraction or execution."""
    with zipfile.ZipFile(path) as z:
        names=z.namelist()
        require(len(set(names))==len(names), 'duplicate archive member')
        require('SHA256SUMS' in names, 'missing archive manifest')
        entries=[line.split('  ',1) for line in z.read('SHA256SUMS').decode('ascii').splitlines() if line]
        require(all(len(x)==2 and checkhash(x[0]) for x in entries), 'malformed checksum list')
        checks={name:digest for digest,name in entries}
        require(len(checks)==len(entries), 'duplicate checksum')
        out={}
        for name in needed:
            require(name in checks and name in names,'missing required member '+name)
            raw=z.read(name)
            require(sha(raw)==checks[name], 'archive member digest mismatch '+name)
            if name in PINS: require(sha(raw)==PINS[name], 'prior checkpoint pin mismatch '+name)
            out[name]=raw
        return out

def leaf(row): return (row['sourceSHA256'],tuple(row['coords']))
def overlap(a,b): return leaf(a)==leaf(b) and max(a['span'][0],b['span'][0])<min(a['span'][1],b['span'][1])

class Cache:
    def __init__(self,directory):
        self.path=Path(directory)
        base=read_members(self.path/FILES['base'],['full-dense-report.json','full-dense-window-manifest.json','full-dense-vectors.npy'])
        cat=read_members(self.path/FILES['catalog'],['catalog-source-scope-report.json','extended-dense-catalog-report.json','catalog-dense-window-manifest.json','catalog-dense-vectors.npy','morphology-full-ablation-report.json','fusion-full-scope-report.json'])
        pilot=read_members(self.path/FILES['pilot'],['actual-pd-retrieval-report.json'])
        self.base_report=json.loads(base['full-dense-report.json'])
        self.report=json.loads(cat['extended-dense-catalog-report.json'])
        self.morph_report=json.loads(cat['morphology-full-ablation-report.json'])
        self.fusion_report=json.loads(cat['fusion-full-scope-report.json'])
        source_scope=json.loads(cat['catalog-source-scope-report.json'])['sources']
        base_scope=json.loads(pilot['actual-pd-retrieval-report.json'])['scopes']
        require(self.report['newScopes']==source_scope and len(source_scope)==86 and len(base_scope)==2,'scope mismatch')
        self.scopes={}
        for item in base_scope+source_scope:
            h=item['sourceSHA256']
            require(checkhash(h) and h not in self.scopes and item['declaredLicense']=='Public Domain','invalid scope')
            if 'case' in item:
                require(item['privateLocalInferenceOnly'] is True and all(item[x] is False for x in ('training','remoteTransfer','publication','goldApproved','rankable')),'base authorization mismatch')
            else:
                require(item['privateLocalDevelopmentOnly'] is True and all(item[x] is False for x in ('trainingAllowed','remoteTransferAllowed','publicationAllowed','goldApproved','rankable')),'catalog authorization mismatch')
            self.scopes[h]=item
        self.rows=[]
        arrs=[]
        self.by_id={}
        self.by_leaf=defaultdict(list)
        self.valid=[]
        for tag, members, prefix, expected, rejects in [
            ('base',base,'full-dense',6296,self.base_report['failedWindows']),
            ('catalog',cat,'catalog-dense',8362,self.report['newFailedWindows'])
        ]:
            rows=json.loads(members[prefix+'-window-manifest.json'])
            matrix=np.load(io.BytesIO(members[prefix+'-vectors.npy']), allow_pickle=False)
            require(len(rows)==expected and matrix.shape==(expected,384) and matrix.dtype==np.float32 and np.isfinite(matrix).all(),'cache shape mismatch')
            observed_rejects=[]
            for i,row in enumerate(rows):
                h=row['sourceSHA256']
                require(h in self.scopes and row['ordinal']==i and type(row['id']) is str and row['id'] and row['id'] not in self.by_id,'identity mismatch')
                require(all(checkhash(row[k]) for k in ('segmentSHA256','quoteSHA256','searchViewSHA256')),'invalid content hash')
                require(type(row['coords']) is list and 1<=len(row['coords'])<=8 and all(type(x) is int and x>=0 for x in row['coords']),'coordinate mismatch')
                require(type(row['span']) is list and len(row['span'])==2 and all(type(x) is int for x in row['span']) and 0<=row['span'][0]<row['span'][1] and row['span'][1]-row['span'][0]<=1500,'span mismatch')
                require(type(row['encoded']) is bool,'invalid encoded status')
                j=len(self.rows)
                if row['encoded']:
                    require(sha(matrix[i].tobytes())==row['vectorSHA256'] and abs(float(np.linalg.norm(matrix[i]))-1)<1e-5 and 1<=row['tokenCount']<=512,'bad vector')
                    self.valid.append(j)
                else:
                    require(np.all(matrix[i]==0) and row['tokenCount']==0 and row['vectorSHA256'] is None,'bad rejected vector')
                    observed_rejects.append(row['id'])
                self.by_id[row['id']]=j
                self.by_leaf[leaf(row)].append(j)
                self.rows.append(row)
            require(observed_rejects==list(rejects),'rejected count/order mismatch')
            arrs.append(matrix)
        self.matrix=np.vstack(arrs)
        require(len(self.scopes)==88 and len(self.rows)==14658 and len(self.valid)==14649,'scope totals mismatch')
        require(set(x['sourceSHA256'] for x in self.rows)==set(self.scopes),'scope without data')
        for bucket in self.by_leaf.values():
            require(len({self.rows[i]['segmentSHA256'] for i in bucket})==1,'leaf digest inconsistent')
        self.valid_set=set(self.valid)

    def metadata(self,i):
        row=self.rows[i]; scope=self.scopes[row['sourceSHA256']]
        return {'id':row['id'],'title':scope['title'],'edition':scope['edition'],
                'sourceSHA256':row['sourceSHA256'],'rawCoordinates':row['coords'][:],
                'start':row['span'][0],'endExclusive':row['span'][1],
                'segmentSHA256':row['segmentSHA256'],'quoteSHA256':row['quoteSHA256'],
                'contentAvailable':False,'rawBytesReverified':False,
                'priorCacheIdentityVerified':True,'canonicalReferenceIndependentlyVerified':False,
                'encoded':row['encoded'],'semanticAnswer':None}
    def exact(self,digest,coords,span=None):
        require(type(digest) is str and digest in self.scopes,'source outside scope')
        require(type(coords) is list and 1<=len(coords)<=8 and all(type(x) is int and x>=0 for x in coords),'invalid coordinate')
        if span is not None:
            require(type(span) is list and len(span)==2 and all(type(x) is int for x in span) and 0<=span[0]<span[1],'invalid span')
        matches=[self.metadata(i) for i in self.by_leaf.get((digest,tuple(coords)),[]) if span is None or self.rows[i]['span']==span]
        return {'mode':'cached-coordinate-metadata-only','status':'not_found' if not matches else 'ambiguous_windows' if len(matches)>1 else 'matched_cached_window','matches':matches,'quote':None,'semanticAnswer':None}
    def phrase(self,phrase):
        require(type(phrase) is str and 5<=len(phrase)<=120 and phrase.strip()==phrase,'invalid phrase')
        return {'mode':'literal-phrase','status':'blocked_raw_source_unavailable','matches':None,'semanticAnswer':None}
    def title(self,title,edition=None):
        require(type(title) is str and title and (edition is None or type(edition) is str),'invalid title')
        matched=[{'sourceSHA256':h,'title':s['title'],'edition':s['edition']} for h,s in self.scopes.items() if s['title']==title and (edition is None or s['edition']==edition)]
        return {'mode':'exact-title-metadata','status':'not_found' if not matched else 'ambiguous' if len(matched)>1 else 'matched','matches':matched,'semanticAnswer':None}
    def rank(self, vector, *, k=5, unique_leaf=False, exclude=None, digest=None):
        require(type(k) is int and 1<=k<=50,'invalid result cap')
        require(type(unique_leaf) is bool and (digest is None or (type(digest) is str and digest in self.scopes)),'invalid ranking mode or scope')
        if exclude is not None: require(type(exclude) is str and exclude in self.by_id,'unknown exclusion')
        vec=np.asarray(vector)
        require(vec.shape==(384,) and vec.dtype.kind=='f' and np.isfinite(vec).all() and abs(float(np.linalg.norm(vec))-1)<1e-5,'invalid normalized vector')
        scores=self.matrix@vec.astype(np.float32)
        order=sorted(self.valid,key=lambda i:(-float(scores[i]),self.rows[i]['id']))
        out=[]
        seen=set()
        for i in order:
            row=self.rows[i]
            if row['id']==exclude or (digest is not None and row['sourceSHA256']!=digest):continue
            identity=leaf(row)
            if unique_leaf and identity in seen:continue
            seen.add(identity)
            out.append((i,float(scores[i])))
            if len(out)==k:break
        return out
    def adjacent_context(self,i,exclude=None):
        # choose one nearest overlapping window by raw coordinate; no query or target labels
        # rejected encoder windows can still be exact metadata pointers, but don't imply relevance
        row=self.rows[i]
        neighbors=[j for j in self.by_leaf[leaf(row)] if j!=i and self.rows[j]['id']!=exclude and overlap(row,self.rows[j])]
        if not neighbors:return None
        return min(neighbors,key=lambda j:(abs(self.rows[j]['span'][0]-row['span'][0]),self.rows[j]['id']))
    def probe(self, window_id,k=5,unique_leaf=False,digest=None,with_context=False):
        require(type(window_id) is str and window_id in self.by_id,'unknown window')
        i=self.by_id[window_id]
        require(i in self.valid_set,'query window was rejected by encoder')
        require(type(with_context) is bool and (not with_context or unique_leaf),'context requires distinct-leaf mode')
        matches=[]
        for j,score in self.rank(self.matrix[i],k=k,unique_leaf=unique_leaf,exclude=window_id,digest=digest):
            item=dict(self.metadata(j),cosine=score,context=None)
            if with_context:
                n=self.adjacent_context(j,exclude=window_id)
                if n is not None:item['context']=dict(self.metadata(n),relationship='overlapping_raw_coordinates_only')
            matches.append(item)
        return {'mode':'cached-passage-vector-probe','status':'diagnostic_only','queryWindow':window_id,'resultCap':k,
                'distinctLeaves':unique_leaf,'contextCapPerCard':1 if with_context else 0,'matches':matches,
                'semanticAnswer':None,'relevanceJudged':False,'textQuerySupported':False}

def main():
    p=argparse.ArgumentParser()
    p.add_argument('checkpoints',type=Path)
    sub=p.add_subparsers(dest='mode',required=True)
    exact=sub.add_parser('coordinate');exact.add_argument('digest');exact.add_argument('coords',type=json.loads);exact.add_argument('--span',type=json.loads)
    title=sub.add_parser('title');title.add_argument('title');title.add_argument('--edition')
    phrase=sub.add_parser('phrase');phrase.add_argument('phrase')
    probe=sub.add_parser('probe');probe.add_argument('window_id');probe.add_argument('--k',type=int,default=5);probe.add_argument('--distinct-leaf',action='store_true');probe.add_argument('--edition-digest');probe.add_argument('--context',action='store_true')
    args=p.parse_args()
    cache=Cache(args.checkpoints)
    if args.mode=='coordinate': result=cache.exact(args.digest,args.coords,args.span)
    elif args.mode=='title': result=cache.title(args.title,args.edition)
    elif args.mode=='phrase': result=cache.phrase(args.phrase)
    else: result=cache.probe(args.window_id,args.k,args.distinct_leaf,args.edition_digest,args.context)
    print(json.dumps(result,ensure_ascii=False,indent=2))
if __name__=='__main__': main()
