"""Fetch public checkpoint queue shards and validate exact Git object and content hashes.
Usage: python recover-checkpoint.py COMMIT CHECKPOINT_PREFIX DEST
CHECKPOINT_PREFIX is the repository path of the continuation directory.
Do not substitute different source editions or retry denied raw-source routes.
"""
import sys,json,subprocess,pathlib,hashlib,concurrent.futures,gzip
repo='Flipper1Zero/Iyun'
commit,prefix,dest=sys.argv[1:4]; dest=pathlib.Path(dest);dest.mkdir(parents=True,exist_ok=True)
def fetch(u):return subprocess.check_output(['curl','-fsSL','--max-time','40',u])
c=json.loads(fetch(f'https://api.github.com/repos/{repo}/git/commits/{commit}'))
assert c['sha']==commit
tree=json.loads(fetch(f'https://api.github.com/repos/{repo}/git/trees/{c["tree"]["sha"]}?recursive=1'))
assert not tree['truncated']
rows=[x for x in tree['tree'] if x['type']=='blob' and x['path'].startswith(prefix+'/coverage/') and any(q in x['path'] for q in ('semantic-resume-','primary-independent-queue-','restore0300.py','finalize0300.py','recover-checkpoint.py'))]
def get(x):
 b=fetch(f'https://raw.githubusercontent.com/{repo}/{commit}/{x["path"]}')
 sha=hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest();assert sha==x['sha']
 (dest/x['path'].split('/')[-1]).write_bytes(b)
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:list(ex.map(get,rows))
for kind in ('semantic-resume','primary-independent-queue'):
 ix=json.loads((dest/(kind+'-index.json')).read_bytes()); total=0;items=0
 for a in ix['files']:
  f=dest/a['file'];f=f if f.exists() else pathlib.Path(str(f)+'.gz')
  b=gzip.decompress(f.read_bytes()) if str(f).endswith('.gz') else f.read_bytes()
  assert hashlib.sha256(b).hexdigest()==a['canonicalSha256']
  ts=json.loads(b)['titles'];items+=len(ts);total+=sum(t['remaining'] for t in ts)
 assert total==ix.get('totalPending',ix.get('candidateTotal'))
 print(kind,items,total)
