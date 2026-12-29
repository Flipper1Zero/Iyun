"""Validate exact pending paired source review records and generate resumable next checkpoint.
No raw text is included in the output. Source references are hash-bound.
"""
import restore0300 as r
import json,hashlib,pathlib,gzip,collections,sys,os
S=pathlib.Path(os.environ.get('IYUN_STAGE','review-stage'))
P=os.environ.get('IYUN_PRIOR_HEAD','ef43a826d9a65f22f237af11c568e2c75a9b3fb0')
MAIN=os.environ.get('IYUN_MAIN_HEAD','035f68127fe8b316c66bacc2ee30e50c2ba838e5')
def gitsha(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
def write(p,d):
 p.parent.mkdir(parents=True,exist_ok=True)
 b=r.canon(d)
 if len(b)>60000:
  p=pathlib.Path(str(p)+'.gz'); p.write_bytes(gzip.compress(b,mtime=0))
 else:p.write_bytes(b)
 return p,r.sha(b)
def key(row):return (tuple(row['coordinate']),row['heSha256'],row['enSha256'])
def evidence(s):return {k:s[k] for k in ('localFile','sourceSha256','edition','license','sourceUrl')}
def scope(kind,dir):
 entries=r.entries(kind);by={t['slug']:t for t in entries}
 notes=collections.defaultdict(list); records=[]; files=list(sorted((S/dir).glob('*/*.json')))
 for f in files:
  d=json.loads(f.read_text()); t=by[f.parent.name]
  assert d['title']==t['title'],f
  for lang in ('he','en'):
   assert evidence(d['sources'][lang])==evidence(t['sources'][lang]),(f,lang)
   assert 'pinnedLocalPath' not in d['sources'][lang],f
  for a in d['records']:
   assert set(a)<= {'coordinate','heSha256','enSha256','status','note','flags'},(f,a.keys())
   assert a['status'] in ('draft-machine-assisted','draft-navigation','held-context','draft','context-hold','witness-disagreement-hold','navigation','reviewed-draft'),(f,a['status'])
   assert a['note'].strip(),f
   notes[t['slug']].append(a)
   records.append((f,a))
 # only fetch/verify changed source groups, every reviewed coordinate must match queue
 ret=[]; flags=[]; counts=collections.Counter(); seen=set()
 for t in entries:
  a=notes[t['slug']]
  if not a:ret.append(t);continue
  full=r.restore(t); bykey={key(x) for x in full['rows']}
  reviewed=set()
  for x in a:
   k=key(x);assert k in bykey and k not in reviewed,(t['title'],k)
   unique=(t['title'],k)
   assert unique not in seen,unique
   reviewed.add(k);seen.add(unique);counts[x['status']]+=1
  left=[x for x in full['rows'] if key(x) not in reviewed]
  if left:ret.append({**t,'remaining':len(left),'coordinateOrder':[x['coordinate'] for x in left],'rowDigestSha256':r.sha(r.canon(left))})
 for f,a in records:
  if a.get('flags'):
   flags.append({'reviewFile':str(f.relative_to(S)),'reviewBlobSha':gitsha(f.read_bytes()),'title':by[f.parent.name]['title'],'coordinate':a['coordinate'],'heSha256':a['heSha256'],'enSha256':a['enSha256'],'status':a['status'],'flags':a['flags']})
 # write compact groups with stable indexes, count exact pending by scope
 ix=r.load(r.D/(kind+'-index.json')); ix['files']=[]; newshards=[]; cur=[]; n=0
 for t in ret:
  if cur and n+t['remaining']>8000:
   newshards.append(cur);cur=[];n=0
  cur.append(t);n+=t['remaining']
 if cur:newshards.append(cur)
 for i,a in enumerate(newshards,1):
  name=f'{kind}-{i:03d}.json';d={'status':'Exact pending coordinate order plus named source evidence; verify exact raw file/edition/license and canonical row digest before review. No source texts.','titles':a}
  _,digest=write(S/'coverage'/name,d)
  ix['files'].append({'file':name,'canonicalSha256':digest,'titleCount':len(a),'coordinates':sum(t['remaining'] for t in a)})
 total=sum(t['remaining'] for t in ret)
 ix['titleCount']=len(set(t['title'] for t in ret))
 if kind=='semantic-resume':
  ix['totalPending']=total;ix.pop('queueFileCanonicalDigest',None)
 else:
  ix['candidateTotal']=total;ix['sourceGroupCount']=len(ret);ix['scopeCounts']=dict(collections.Counter({cat:sum(t['remaining'] for t in ret if t['category']==cat) for cat in set(t['category'] for t in ret)}))
 write(S/'coverage'/(kind+'-index.json'),ix)
 write(S/'coverage'/(dir+'-editorial-delta.json'),{'status':'Unapproved flags; context holds are not editorial corrections. Exact review records refer to this checkpoint. Earlier cumulative queue remains in prior checkpoints.','priorCheckpoint':P,'records':flags})
 return {'initial':sum(t['remaining'] for t in entries),'reviewed':len(records),'counts':dict(counts),'pending':total,'pendingTitles':ix['titleCount'],'flaggedRows':len(flags),'flagOccurrences':sum(len(x['flags']) for x in flags),'titlesReviewed':len(notes.keys() & set(f.parent.name for f in files))}
if __name__=='__main__':
 # remove generated artifacts before regeneration; source notes immutable
 for p in (S/'coverage').glob('*'):p.unlink()
 summary={'status':'Machine-assisted exact source review, not scholarly validation or a release. No raw source publication or applied correction.','priorHead':P,'mainUnchanged':MAIN,'genre':scope('semantic-resume','genre-notes'),'primary':scope('primary-independent-queue','primary-notes')}
 # include recovery scripts in checkpoint, no local private file contents
 for name in ('restore0300.py','finalize0300.py','recover-checkpoint.py'):
  (S/'coverage'/name).write_text(pathlib.Path(name).read_text().replace('queue-input','queue-input').replace('raw-source-cache','raw-source-cache').replace('review-stage','review-stage'))
 summary['fileManifest']=[{'file':str(p.relative_to(S)),'sha256':r.sha(p.read_bytes()),'gitBlobSha':gitsha(p.read_bytes())} for p in sorted(S.rglob('*')) if p.is_file() and p.name!='batch-ledger.json']
 (S/'batch-ledger.json').write_bytes(r.canon(summary))
 print(json.dumps({k:v for k,v in summary.items() if k!='fileManifest'},indent=2))
