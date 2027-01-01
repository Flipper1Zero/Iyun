"""Private candidate-source lexical index, not a model endpoint or benchmark corpus.
Uses built-in SQLite FTS5. Indexes exactly hash-verified nonactivated staged JSON.
Never guesses canonical reference for generic jagged arrays; raw coordinates only.
"""
import argparse,hashlib,json,pathlib,sqlite3,unicodedata,re,os
ROOT=pathlib.Path(__file__).resolve().parent.parent;V8=ROOT.parent/'iyunbench-v8'
DB=ROOT/'reports'/'private-review-index.sqlite3'
def require(v,m):
    if not v:raise ValueError(m)
def sha(b):return hashlib.sha256(b).hexdigest()
def norm(src):
    return ''.join(c for c in unicodedata.normalize('NFKD',src).casefold() if not unicodedata.combining(c))
def tokens(src):return re.findall(r'[^\W_]+',norm(src),re.UNICODE)
def flatten(v,coords=()):
    if isinstance(v,str):
        if v.strip():yield coords,v
    elif isinstance(v,list):
        for i,x in enumerate(v):yield from flatten(x,coords+(i,))
    else:raise ValueError('unsupported text payload')
def refs(title,edition,section_names,coords):
    if edition=='Wikisource Talmud Bavli' and section_names==['Daf','Line'] and len(coords)==2:
        a,b=coords;return f'{title} {a//2+1}{"b" if a%2 else "a"}:{b+1}'
    return None
def open_db(path):
    d=sqlite3.connect(path)
    d.executescript("""CREATE TABLE IF NOT EXISTS source_files(hash TEXT PRIMARY KEY,title TEXT NOT NULL,edition TEXT NOT NULL,language TEXT NOT NULL,license TEXT NOT NULL,origin TEXT,segments INTEGER NOT NULL,activated INTEGER NOT NULL CHECK(activated=0));
    CREATE TABLE IF NOT EXISTS segments(id INTEGER PRIMARY KEY,file_hash TEXT NOT NULL,coord TEXT NOT NULL,candidate_ref TEXT,seg_hash TEXT NOT NULL,codepoints INTEGER NOT NULL,UNIQUE(file_hash,coord),FOREIGN KEY(file_hash) REFERENCES source_files(hash));
    CREATE VIRTUAL TABLE IF NOT EXISTS terms USING fts5(normalized,title,tokenize='unicode61');""")
    return d
def index_one(db,raw,meta):
    h=sha(raw)
    require(h==meta['sha256'] and meta['status']=='staged_unapproved' and meta['authorizedForBenchmark'] is False,'no source activation; digest mismatch')
    if db.execute('SELECT 1 FROM source_files WHERE hash=?',(h,)).fetchone():return 0
    d=json.loads(raw);require(type(d) is dict and d['title']==meta['title'] and d['versionTitle']==meta['edition'] and d['license']==meta['license'],'edition mismatch')
    rows=list(flatten(d['text']));require(rows,'no text')
    with db:
        db.execute('INSERT INTO source_files VALUES(?,?,?,?,?,?,?,0)',(h,d['title'],d['versionTitle'],d['language'],d['license'],d.get('versionSource'),len(rows)))
        for c,t in rows:
            a=db.execute('INSERT INTO segments(file_hash,coord,candidate_ref,seg_hash,codepoints) VALUES(?,?,?,?,?)',(h,json.dumps(c),refs(d['title'],d['versionTitle'],d.get('sectionNames'),c),sha(t.encode()),len(t)))
            db.execute('INSERT INTO terms(rowid,normalized,title) VALUES(?,?,?)',(a.lastrowid,norm(t),norm(d['title'])))
    return len(rows)
def build():
    # Capture committed ledger rows at moment of query. Stage worker saves raw bytes before recording.
    import stage_full as stage
    rows,*_=stage.validate_plan()
    dbsrc=sqlite3.connect('file:'+str(ROOT/'reports/full-library-staging.sqlite3')+'?mode=ro',uri=True)
    snapshot=list(dbsrc.execute("SELECT id,result FROM candidates WHERE status='staged_unapproved'"));dbsrc.close()
    items=[]
    for ident,rtext in snapshot:
        m=rows[tuple(json.loads(ident))];r=json.loads(rtext);require(not r['authorizedForBenchmark'] and r['packet']==r['sha256']+'.json','bad candidate file')
        items.append((ROOT/'private-full-corpus'/r['packet'],{**r,'title':m['title'],'edition':m['edition'],'license':r['license'],'status':'staged_unapproved'}))
    alt=json.loads((V8/'reports/private-bavli-ledger.json').read_text())['rows']
    for m in alt:
        if m['status']=='staged_unapproved':
            require(m['privatePacket']==m['sha256']+'.json','bad alternate packet')
            items.append((V8/'reports/private-bavli-packets'/m['privatePacket'],m))
    desired={m['sha256'] for _,m in items}
    db=open_db(DB);existing={r[0] for r in db.execute('SELECT hash FROM source_files')};require(existing<=desired,'index contains now-excluded file; rebuild review index instead')
    total=0
    for file,m in items:
        if m['sha256'] not in existing:
            total+=index_one(db,file.read_bytes(),m);existing.add(m['sha256'])
    s={'kind':'private review-only candidate search; no model-facing access, no score','stageRowsAtSnapshot':len(snapshot),'alternateFiles':len(alt),'uniqueIndexedFiles':db.execute('SELECT count(*) FROM source_files').fetchone()[0],'indexedLeafSegments':db.execute('SELECT count(*) FROM segments').fetchone()[0],'addedLeafSegments':total,'sourceManifestDigest':sha(json.dumps(sorted(desired)).encode()),'sourceAuthorized':0,'gold':0}
    db.close();(ROOT/'reports/private-review-index-summary.json').write_text(json.dumps(s,indent=2)+'\n');print(s)
def search(db,query,k=10):
    require(type(query) is str and 0<len(query)<=1000 and type(k) is int and 1<=k<=100,'query bound')
    ts=tokens(query);require(bool(ts) and len(ts)<=40,'invalid query terms')
    expr=' OR '.join('"'+s+'"' for s in ts)
    found=db.execute('''SELECT f.title,f.edition,s.candidate_ref,s.coord,s.file_hash,s.seg_hash,s.codepoints,bm25(terms) FROM terms JOIN segments s ON s.id=terms.rowid JOIN source_files f ON f.hash=s.file_hash WHERE terms MATCH ? AND f.activated=0 ORDER BY bm25(terms),s.id LIMIT ?''',(expr,k)).fetchall()
    return [{'title':a,'edition':b,'candidateRef':c,'rawCoords':json.loads(d),'fileSHA256':e,'segmentSHA256':f,'codepoints':g,'bm25':h,'modelFacing':False} for a,b,c,d,e,f,g,h in found]
def main():
    p=argparse.ArgumentParser();p.add_argument('--build-private-review-index',action='store_true');p.add_argument('--private-query');p.add_argument('--limit',type=int,default=10);a=p.parse_args()
    if a.build_private_review_index:build()
    elif a.private_query:
        d=sqlite3.connect('file:'+str(DB)+'?mode=ro',uri=True);print(json.dumps(search(d,a.private_query,a.limit),ensure_ascii=False,indent=2));d.close()
    else:print('Requires explicit private review index action; no model access.')
if __name__=='__main__':main()
