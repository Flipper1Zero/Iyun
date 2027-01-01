"""Original NumPy BERT encoder for ONE pinned E5-small data-only checkpoint.

Experimental, restricted original fictional ASCII/Hebrew smoke input only.
No downloaded Python/JS/executable/pickle, no inference service or Torah data.
This is not a validated replacement for the official tokenizer/runtime.
"""
from __future__ import annotations
import base64,hashlib,json,math,mmap,re,struct,time,unicodedata,resource
from pathlib import Path
import numpy as np
from scipy.special import erf
from embedding_local import evaluate,DOCUMENTS,QUERIES
from native_local import require,canon
HERE=Path(__file__).resolve().parent
ART=HERE/'e5-artifacts'
REV='fd1525a9fd15316a2d503bf26ab031a61d056e98'
MODEL='intfloat/multilingual-e5-small:'+REV
HASHES={'model.safetensors':'1a55775f53449dac10a2bcbc312469fac40b96d53198c407081a831f81c98477','tokenizer.json':'0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39'}
CONFIG_BLOB='60a2a84020f1d74cc53ea9e8c4e91cf4af6c2b68'
FILE_SIZES={'model.safetensors':470641600,'tokenizer.json':17082730,'config.json':655}
def sha_file(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def verify_files(root=ART):
 root=Path(root)
 for name,size in FILE_SIZES.items():
  p=root/name
  require(p.is_file() and not p.is_symlink() and p.stat().st_size==size,'missing/incorrect artifact: '+name)
  if name in HASHES:require(sha_file(p)==HASHES[name],'artifact hash mismatch: '+name)
 b=(root/'config.json').read_bytes()
 require(hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()==CONFIG_BLOB,'config git-blob mismatch')
 c=json.loads(b)
 require({k:c[k] for k in ('hidden_size','intermediate_size','num_attention_heads','num_hidden_layers','max_position_embeddings','vocab_size','type_vocab_size','model_type','hidden_act','layer_norm_eps')}=={
  'hidden_size':384,'intermediate_size':1536,'num_attention_heads':12,'num_hidden_layers':12,'max_position_embeddings':512,'vocab_size':250037,'type_vocab_size':2,'model_type':'bert','hidden_act':'gelu','layer_norm_eps':1e-12},'unexpected architecture')
 return {'revision':REV,'files':{n:{'bytes':FILE_SIZES[n],'sha256':sha_file(root/n)} for n in FILE_SIZES},'modelCardLicense':'MIT (publisher declaration at pinned revision)','loadedExecutableCode':False,'pickleLoaded':False}
class RestrictedTokenizer:
 """Only plain ASCII/Hebrew letters, no niqqud/combining marks/control tokens.
    Inspect the model's actual precompiled table for per-codepoint mapping.
    Segmentation uses Viterbi over its actual Unigram vocabulary. Unknown or
    ambiguous tie is rejected rather than silently substituting.
 """
 def __init__(self,root=ART):
  data=json.loads((Path(root)/'tokenizer.json').read_text())
  require(data['model']['type']=='Unigram' and data['model']['unk_id']==3,'unexpected tokenizer')
  pre=data['pre_tokenizer'];require(pre=={'type':'Metaspace','replacement':'▁','add_prefix_space':True},'unexpected metaspace')
  post=data['post_processor']['special_tokens'];require(post['<s>']['ids']==[0] and post['</s>']['ids']==[2],'unexpected special tokens')
  norm=data['normalizer']['normalizers'];require(len(norm)==2 and norm[0]['type']=='Precompiled' and norm[1]=={'type':'Replace','pattern':{'Regex':' {2,}'},'content':' '},'unexpected normalizer')
  raw=base64.b64decode(norm[0]['precompiled_charsmap'],validate=True);n=struct.unpack_from('<I',raw,0)[0]
  require(0<n<len(raw)-4 and n%4==0,'invalid charsmap size')
  self.units=struct.unpack_from('<'+'I'*(n//4),raw,4);self.replacements=raw[n+4:]
  self.vocab=data['model']['vocab'];require(len(self.vocab)==250002 and self.vocab[0][0]=='<s>' and self.vocab[2][0]=='</s>' and self.vocab[3][0]=='<unk>','unexpected vocab')
  self.v={};self.maxlen=0
  for id,p in enumerate(self.vocab):
   if id in (0,1,2,3,250001):continue
   piece,score=p
   require(type(piece)is str and len(piece)>0 and math.isfinite(score),'bad vocabulary')
   if piece in self.v:raise ValueError('duplicate vocabulary token')
   self.v[piece]=(id,float(score));self.maxlen=max(self.maxlen,len(piece))
 def unit(self,i):
  require(type(i)is int and 0<=i<len(self.units),'charsmap offset outside table');return self.units[i]
 @staticmethod
 def offset(unit):return (unit>>10) << ((unit & 0x200)>>6)
 def normalize_char(self,char):
  # Treat the precompiled map as data. Exact single-character lookup only.
  # Refuse a partial prefix or malformed offset.
  raw=char.encode();node=self.offset(self.unit(0));u=0
  for b in raw:
   i=node^b
   if not 0<=i<len(self.units):return char
   u=self.unit(i)
   if (u & 0x800000ff)!=b:return char
   node=i^self.offset(u)
  if not u&0x100:return char
  offset=self.unit(node)&0x7fffffff
  require(offset<len(self.replacements),'charsmap replacement outside table')
  end=self.replacements.find(b'\0',offset)
  require(end>=offset,'malformed replacement');return self.replacements[offset:end].decode()
 def normalize(self,text):
  require(type(text)is str and 1<=len(text)<=2000 and all(32<=ord(c)<=126 or '\u05d0'<=c<='\u05ea' for c in text),'restricted tokenizer only supports printable ASCII and unpointed Hebrew')
  require(not any(t in text for t in ('<s>','</s>','<unk>','<mask>','<pad>')),'special-token literal rejected')
  x=''.join(self.normalize_char(c) for c in text)
  require(x==text,'fixture restricted to identity-normalized characters')
  require(x==x.strip() and '  ' not in x,'fixture restricted to simple spaces')
  return x
 def _word(self,word):
  n=len(word);best=[-math.inf]*(n+1);back=[None]*(n+1);best[0]=0.0
  for i in range(n):
   if not math.isfinite(best[i]):continue
   for j in range(i+1,min(n,i+self.maxlen)+1):
    p=self.v.get(word[i:j])
    if p is None:continue
    id,score=p;total=best[i]+score
    if total>best[j]+1e-12:
     best[j]=total;back[j]=(i,id)
    elif abs(total-best[j])<=1e-12 and back[j]!=(i,id):
     raise ValueError('ambiguous segmentation tie; parity not verified')
  require(back[n] is not None,'unknown piece; refusing approximate tokenization')
  ids=[];i=n
  while i:
   require(back[i] is not None,'invalid path');i,id=back[i];ids.append(id)
  return list(reversed(ids))
 def encode(self,text):
  x=self.normalize(text);ids=[0]
  for word in x.split(' '):ids.extend(self._word('▁'+word))
  ids.append(2)
  require(len(ids)<=512 and all(0<=i<len(self.vocab) for i in ids),'token cap or invalid token')
  reconstructed=''.join(self.vocab[i][0] for i in ids[1:-1])
  require(reconstructed=='▁'+x.replace(' ','▁'),'tokenization not round-trip exact for fixture')
  return ids
class Weights:
 """Read-only mmap, strict shape/dtype/coverage validation, never pickle."""
 def __init__(self,path=ART/'model.safetensors'):
  self.file=Path(path).open('rb');self.mm=mmap.mmap(self.file.fileno(),0,access=mmap.ACCESS_READ)
  n=struct.unpack_from('<Q',self.mm,0)[0];require(1<=n<1_000_000 and 8+n<len(self.mm),'bad safetensors header')
  def unique(p):
   d={}
   for k,v in p:
    require(k not in d,'duplicate header key');d[k]=v
   return d
  h=json.loads(self.mm[8:8+n],object_pairs_hook=unique)
  require(h.pop('__metadata__',{})=={'format':'pt'},'unexpected format metadata')
  expect={}
  def f(k,s,dt='F32'):expect[k]=(tuple(s),dt)
  def pair(name,shape):f(name+'.weight',shape);f(name+'.bias',[shape[0]])
  f('embeddings.position_ids',[1,512],'I64')
  f('embeddings.word_embeddings.weight',[250037,384])
  f('embeddings.position_embeddings.weight',[512,384]);f('embeddings.token_type_embeddings.weight',[2,384])
  pair('embeddings.LayerNorm',[384])
  for i in range(12):
   p=f'encoder.layer.{i}.'
   for proj in ('query','key','value'):pair(p+'attention.self.'+proj,[384,384])
   pair(p+'attention.output.dense',[384,384]);pair(p+'attention.output.LayerNorm',[384])
   pair(p+'intermediate.dense',[1536,384]);pair(p+'output.dense',[384,1536]);pair(p+'output.LayerNorm',[384])
  pair('pooler.dense',[384,384])
  require(set(h)==set(expect),'unexpected/missing tensor names')
  arrays={};ranges=[];offset=8+n
  for name,(shape,typ) in expect.items():
   r=h[name];require(set(r)=={'dtype','shape','data_offsets'} and tuple(r['shape'])==shape and r['dtype']==typ,'shape or dtype mismatch: '+name)
   dt=np.dtype('<f4' if typ=='F32' else '<i8');a,b=r['data_offsets']
   require(type(a)is int and type(b)is int and 0<=a<=b<=len(self.mm)-offset and b-a==math.prod(shape)*dt.itemsize,'tensor range mismatch')
   ranges.append((a,b));arrays[name]=np.ndarray(shape,dtype=dt,buffer=self.mm,offset=offset+a)
  ordered=sorted(ranges);require(ordered[0][0]==0 and ordered[-1][1]==len(self.mm)-offset and all(x[1]==y[0] for x,y in zip(ordered,ordered[1:])),'tensor gap or overlap')
  require(np.array_equal(arrays['embeddings.position_ids'],np.arange(512)[None,:]),'unexpected absolute positions')
  self.arr=arrays
 def get(self,k):return self.arr[k]
 def close(self):self.arr.clear();self.mm.close();self.file.close()
def layer_norm(x,w,b):
 mean=x.mean(axis=-1,keepdims=True);var=((x-mean)**2).mean(axis=-1,keepdims=True)
 return ((x-mean)/np.sqrt(var+np.float32(1e-12)))*w+b
def softmax(x):
 z=np.exp(x-x.max(axis=-1,keepdims=True));return z/z.sum(axis=-1,keepdims=True)
def gelu(x):return np.float32(.5)*x*(np.float32(1)+erf(x/np.float32(math.sqrt(2))))
class Encoder:
 def __init__(self,w):self.w=w
 def dense(self,x,p):return x @ self.w.get(p+'.weight').T+self.w.get(p+'.bias')
 def norm(self,x,p):return layer_norm(x,self.w.get(p+'.weight'),self.w.get(p+'.bias'))
 def run(self,ids):
  require(type(ids)is list and 2<=len(ids)<=512 and all(type(i)is int and 0<=i<250037 for i in ids),'bad input IDs')
  n=len(ids);x=self.w.get('embeddings.word_embeddings.weight')[ids].copy()
  x+=self.w.get('embeddings.position_embeddings.weight')[:n]
  x+=self.w.get('embeddings.token_type_embeddings.weight')[0]
  x=self.norm(x,'embeddings.LayerNorm')
  for i in range(12):
   p=f'encoder.layer.{i}.'
   q,k,v=[self.dense(x,p+'attention.self.'+a).reshape(n,12,32).transpose(1,0,2) for a in ('query','key','value')]
   atten=softmax((q@k.transpose(0,2,1))/np.float32(math.sqrt(32)))
   attn=(atten@v).transpose(1,0,2).reshape(n,384)
   y=self.norm(x+self.dense(attn,p+'attention.output.dense'),p+'attention.output.LayerNorm')
   x=self.norm(y+self.dense(gelu(self.dense(y,p+'intermediate.dense')),p+'output.dense'),p+'output.LayerNorm')
   require(np.isfinite(x).all(),'nonfinite hidden state')
  # No padding: all positions, including special tokens, are valid.
  avg=x.mean(axis=0);length=np.linalg.norm(avg);require(np.isfinite(length) and length>0,'invalid pooled embedding')
  return np.asarray(avg/length,dtype=np.float32)
def main():
 start=time.monotonic();proof=verify_files();tok=RestrictedTokenizer();w=Weights();enc=Encoder(w);observations=[]
 allowed={f'passage: {text}' for i,text,lang in DOCUMENTS if i!='fiction:outside'}|{f'query: {q}' for q,lang,expected in QUERIES}
 def data_only(body):
  require(body['model']==MODEL and set(body)=={'model','input','encoding_format'} and body['encoding_format']=='float' and 1<=len(body['input'])<=5 and set(body['input'])<=allowed,'only exact fictional fixture permitted')
  items=[];tokens=0
  for i,s in enumerate(body['input']):
   ids=tok.encode(s);tokens+=len(ids);a=enc.run(ids)
   observations.append({'textSHA256':hashlib.sha256(s.encode()).hexdigest(),'inputIDs':ids,'tokens':len(ids),'embeddingSHA256':hashlib.sha256(a.tobytes()).hexdigest(),'norm':float(np.linalg.norm(a))})
   items.append({'index':i,'embedding':a.tolist()})
  return {'model':MODEL,'data':items,'usage':{'prompt_tokens':tokens,'total_tokens':tokens}}
 try:r=evaluate(data_only,MODEL,384,'operator-local-synthetic')
 finally:w.close()
 require(r['status']=='synthetic-retrieval-protocol-complete','data-only run failed')
 r.update({'actualPinnedWeightsExecuted':True,'officialRuntimeParityVerified':False,'tokenizerParityVerified':False,'localEmbeddingModelCalls':2,'localEncodedInputs':len(observations),'actualRemoteProviderCalls':0,'paidUsd':0,'implementation':'original NumPy/SciPy fixed BERT architecture; restricted experimental tokenizer','artifactProof':proof,'observations':observations,'seconds':round(time.monotonic()-start,3),'peakRssKiB':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,'notTorahBenchmark':True,'rankable':False})
 (HERE/'e5-actual-synthetic-report.json').write_text(json.dumps(r,indent=2,ensure_ascii=False)+'\n')
 print({k:r[k] for k in ('status','actualPinnedWeightsExecuted','localEncodedInputs','seconds','peakRssKiB','actualRemoteProviderCalls','paidUsd','rankable')})
 for q,info in zip(QUERIES,r['results']):print(q[1],q[0],info['dense'][0]['id'],info['dense'][0]['similarity'],info['hybrid'][:2])
if __name__=='__main__':main()
