import json,gzip,hashlib,subprocess,pathlib,sys,concurrent.futures
import os
D=pathlib.Path(os.environ.get('IYUN_QUEUE_DIR','queue-input')); RAW=pathlib.Path(os.environ.get('IYUN_RAW_DIR','raw-source-cache'))
RAW.mkdir(parents=True,exist_ok=True)
def canon(v):return json.dumps(v,ensure_ascii=False,separators=(',',':'),sort_keys=True).encode()
def sha(b):return hashlib.sha256(b).hexdigest()
def load(f):return json.load(gzip.open(f) if str(f).endswith('.gz') else open(f))
def entries(kind):
 ix=load(D/(kind+'-index.json')); out=[]
 for a in ix['files']:
  f=D/a['file']; f=f if f.exists() else pathlib.Path(str(f)+'.gz')
  d=load(f); assert sha(gzip.open(f).read() if str(f).endswith(".gz") else f.read_bytes())==a["canonicalSha256"],f
  out.extend(d['titles'])
 return out
def raw(s):
 f=RAW/s['localFile']
 if not f.exists():
  tmp=pathlib.Path(str(f)+'.'+str(__import__('os').getpid())+'.tmp')
  subprocess.run(['curl','-fsSL','--max-time','30',s['sourceUrl'],'-o',str(tmp)],check=True)
  assert sha(tmp.read_bytes())==s['sourceSha256'],f
  tmp.replace(f)
 b=f.read_bytes();assert sha(b)==s['sourceSha256'],f
 d=json.loads(b)
 assert d['versionTitle']==s['edition'],(f,d.get('versionTitle'),s['edition'])
 assert d.get('license')==s['license'],(f,d.get('license'),s['license'])
 return d['text']
def at(t,coord):
 for k in coord:t=t[k-1] if isinstance(k,int) else t[k]
 assert isinstance(t,str),(coord,type(t))
 return t
def restore(t):
 h,e=raw(t['sources']['he']),raw(t['sources']['en'])
 rows=[{'coordinate':c,'heSha256':sha(at(h,c).encode()),'enSha256':sha(at(e,c).encode())} for c in t['coordinateOrder']]
 assert len(rows)==t['remaining'] and sha(canon(rows))==t['rowDigestSha256'],t['title']
 return {**t,'rows':rows}
if __name__=='__main__':
 kind=sys.argv[1]; start,end=map(int,sys.argv[2:4]); out=[]
 for t in entries(kind)[start:end]:
  try: out.append(restore(t));print(t['title'],t['remaining'],flush=True)
  except Exception as e:print('HOLD',t['title'],repr(e),flush=True)
 p=pathlib.Path(sys.argv[4]);p.write_bytes(canon({'titles':out}));print('verified',len(out),sum(t['remaining'] for t in out),flush=True)
