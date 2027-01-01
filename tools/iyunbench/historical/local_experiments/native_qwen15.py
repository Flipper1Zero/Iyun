"""Experimental original CPU Qwen2.5 1.5B decoder, pinned BF16 safetensors only.
Restricted ASCII fictional exercises. No released Torah model, third-party
executable downloads, training, remote inference, or benchmark rank.
"""
from __future__ import annotations
import functools,hashlib,json,math,mmap,re,resource,struct,time
from pathlib import Path
import numpy as np
from scipy.special import expit
from native_local import run,verify_trace,strict_json,canon,MODEL_RE,require
HERE=Path(__file__).resolve().parent
ART=HERE/'qwen15-artifacts'
REV='989aa7980e4cf806f80c7fef2b1adb7bc71aa306'
MODEL='Qwen/Qwen2.5-1.5B-Instruct:'+REV
WEIGHT_SHA='dd924a11b4c220f385b51ffa522daea7c9f3d850e31b162bb5661df483c6d3ee'
BLOBS={'config.json':(660,'f81ead14ab072d65a07817f83a3ee0e5a1890d10'),'tokenizer.json':(7031645,'443909a61d429dff23010e5bddd28ff530edda00'),'tokenizer_config.json':(7305,'07bfe0640cb5a0037f9322287fbfc682806cf672'),'LICENSE':(11343,'6634c8cc3133b3848ec74b9f275acaaa1ea618ab')}
MAX_CONTEXT=2048
MAX_NEW=160
HIDDEN=1536;NHEAD=12;NKV=2;HD=128;LAYERS=28;INTER=8960;VOCAB=151936
EOS={151643,151645}
def hash_file(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def verify_artifacts(root=ART):
 root=Path(root);p=root/'model.safetensors'
 require(p.is_file() and not p.is_symlink() and p.stat().st_size==3087467144 and hash_file(p)==WEIGHT_SHA,'missing or mismatched Qwen weights')
 hashes={'model.safetensors':{'bytes':p.stat().st_size,'sha256':WEIGHT_SHA}}
 for n,(size,blob) in BLOBS.items():
  p=root/n;require(p.is_file() and not p.is_symlink() and p.stat().st_size==size,'missing data artifact')
  b=p.read_bytes();require(hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()==blob,'Git blob mismatch')
  hashes[n]={'bytes':size,'sha256':hashlib.sha256(b).hexdigest(),'gitBlob':blob}
 c=json.loads((root/'config.json').read_text())
 require({k:c[k] for k in ('hidden_size','intermediate_size','num_attention_heads','num_key_value_heads','num_hidden_layers','vocab_size','model_type','hidden_act','rms_norm_eps','rope_theta','tie_word_embeddings','use_sliding_window')}=={'hidden_size':HIDDEN,'intermediate_size':INTER,'num_attention_heads':NHEAD,'num_key_value_heads':NKV,'num_hidden_layers':LAYERS,'vocab_size':VOCAB,'model_type':'qwen2','hidden_act':'silu','rms_norm_eps':1e-6,'rope_theta':1000000.0,'tie_word_embeddings':True,'use_sliding_window':False},'unexpected architecture')
 require(c['hidden_size']//c['num_attention_heads']==HD and c['max_position_embeddings']==32768,'unexpected head or position dimension')
 return {'revision':REV,'modelCardLicense':'Apache-2.0 (publisher metadata and LICENSE)','files':hashes,'loadedExecutableCode':False,'pickleLoaded':False}
class ASCIIBPE:
 """Qwen ByteLevel BPE only for ASCII controlled fixture prompt.
 Uses the pinned data tokenizer vocabulary and merge table; no Jinja or
 downloaded tokenizer code. Official runtime parity still unverified.
 """
 PATTERN=re.compile(r"(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\nA-Za-z0-9]?[A-Za-z]+|[0-9]| ?[^\sA-Za-z0-9]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+")
 def __init__(self,root=ART):
  t=json.loads((Path(root)/'tokenizer.json').read_text())
  require(t['model']['type']=='BPE' and t['normalizer']=={'type':'NFC'},'unexpected tokenizer architecture')
  pre=t['pre_tokenizer']['pretokenizers'];require([x['type'] for x in pre]==['Split','ByteLevel'] and pre[1]['add_prefix_space'] is False and pre[1]['use_regex'] is False,'unexpected pretokenizers')
  self.v=t['model']['vocab'];require(len(self.v)==151643 and set(self.v.values())==set(range(151643)),'unexpected vocabulary')
  self.special={r['content']:r['id'] for r in t['added_tokens']}
  require({k:self.special[k] for k in ('<|im_start|>','<|im_end|>','<|endoftext|>','<tool_call>','</tool_call>')}=={'<|im_start|>':151644,'<|im_end|>':151645,'<|endoftext|>':151643,'<tool_call>':151657,'</tool_call>':151658},'unexpected added-token mapping')
  self.special_re=re.compile('('+'|'.join(re.escape(x) for x in sorted(self.special,key=len,reverse=True))+')')
  self.inv={i:t for t,i in self.v.items()};self.reverse_special={i:t for t,i in self.special.items()}
  self.ranks={}
  for i,r in enumerate(t['model']['merges']):
   pair=tuple(r.split(' ') if isinstance(r,str) else r)
   require(len(pair)==2 and pair not in self.ranks,'bad merge table')
   self.ranks[pair]=i
  bs=list(range(33,127))+list(range(161,173))+list(range(174,256));cs=bs.copy();n=0
  for b in range(256):
   if b not in bs:bs.append(b);cs.append(256+n);n+=1
  self.enc=dict(zip(bs,map(chr,cs)));self.dec={c:b for b,c in self.enc.items()}
 @functools.lru_cache(maxsize=4096)
 def bpe(self,segment):
  pieces=list(''.join(self.enc[x] for x in segment.encode('ascii')))
  while len(pieces)>1:
   pairs={(pieces[i],pieces[i+1]) for i in range(len(pieces)-1)}
   pair=min(pairs,key=lambda p:self.ranks.get(p,math.inf))
   if pair not in self.ranks:break
   nxt=[];i=0
   while i<len(pieces):
    if i+1<len(pieces) and (pieces[i],pieces[i+1])==pair:nxt.append(pieces[i]+pieces[i+1]);i+=2
    else:nxt.append(pieces[i]);i+=1
   pieces=nxt
  require(all(x in self.v for x in pieces),'unmapped BPE piece');return tuple(self.v[x] for x in pieces)
 def encode(self,text):
  require(type(text)is str and 0<len(text)<=50000 and text.isascii(),'restricted ASCII fixture prompt only')
  ids=[]
  for chunk in self.special_re.split(text):
   if not chunk:continue
   if chunk in self.special:ids.append(self.special[chunk]);continue
   segments=self.PATTERN.findall(chunk);require(''.join(segments)==chunk,'tokenization lost bytes')
   for seg in segments:ids.extend(self.bpe(seg))
  require(self.decode(ids)==text,'tokenization did not roundtrip');return ids
 def decode(self,ids):
  out=[];buf=bytearray()
  def flush():
   if buf:out.append(buf.decode('utf-8',errors='strict'));buf.clear()
  for i in ids:
   if i in self.reverse_special:flush();out.append(self.reverse_special[i]);continue
   require(i in self.inv,'unmapped generated token');buf.extend(self.dec[c] for c in self.inv[i])
  flush();return ''.join(out)
class Weights:
 """Strict data-only BF16 layout, convert once to F32 for CPU BLAS."""
 def __init__(self,path=ART/'model.safetensors'):
  f=Path(path).open('rb');mm=mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ)
  def unique(p):
   d={}
   for k,v in p:require(k not in d,'duplicate header key');d[k]=v
   return d
  try:
   n=struct.unpack_from('<Q',mm,0)[0];require(1<=n<1000000 and n+8<len(mm),'invalid header')
   h=json.loads(mm[8:8+n],object_pairs_hook=unique);require(h.pop('__metadata__',{})=={'format':'pt'},'unknown metadata')
   E={'model.embed_tokens.weight':(VOCAB,HIDDEN),'model.norm.weight':(HIDDEN,)}
   for i in range(LAYERS):
    p=f'model.layers.{i}.'
    for proj,shape in [('q_proj',(NHEAD*HD,HIDDEN)),('k_proj',(NKV*HD,HIDDEN)),('v_proj',(NKV*HD,HIDDEN))]:
     E[p+'self_attn.'+proj+'.weight']=shape;E[p+'self_attn.'+proj+'.bias']=(shape[0],)
    E[p+'self_attn.o_proj.weight']=(HIDDEN,HIDDEN)
    E[p+'mlp.gate_proj.weight']=(INTER,HIDDEN);E[p+'mlp.up_proj.weight']=(INTER,HIDDEN);E[p+'mlp.down_proj.weight']=(HIDDEN,INTER)
    E[p+'input_layernorm.weight']=(HIDDEN,);E[p+'post_attention_layernorm.weight']=(HIDDEN,)
   require(set(E)==set(h),'unexpected tensor names: '+str(sorted(set(h)^set(E))[:15]))
   ranges=[]
   for k,shape in E.items():
    x=h[k];require(set(x)=={'dtype','shape','data_offsets'} and x['dtype']=='BF16' and tuple(x['shape'])==shape,'weight mismatch: '+k)
    a,b=x['data_offsets'];require(type(a)is int and type(b)is int and 0<=a<=b<=len(mm)-8-n and b-a==2*math.prod(shape),'bad tensor range')
    ranges.append((a,b))
   order=sorted(ranges);require(order[0][0]==0 and order[-1][1]==len(mm)-8-n and all(a[1]==b[0] for a,b in zip(order,order[1:])),'tensor range gap/overlap')
   self.arr={}
   for k,shape in E.items():
    a,b=h[k]['data_offsets'];raw=np.ndarray(shape,dtype='<u2',buffer=mm,offset=8+n+a)
    # BF16 data -> IEEE F32 by setting the high 16 bits, no executable loader.
    w=np.left_shift(raw,16,dtype=np.uint32).view(np.float32)
    require(np.isfinite(w).all(),'invalid tensor');self.arr[k]=w
    del raw
  finally:mm.close();f.close()
 def __getitem__(self,k):return self.arr[k]
def rms(x,w):return x*(1/np.sqrt((x*x).mean(axis=-1,keepdims=True)+np.float32(1e-6)))*w
def rotate(x):
 half=x.shape[-1]//2;return np.concatenate([-x[...,half:],x[...,:half]],axis=-1)
def softmax(a):
 x=np.exp(a-a.max(axis=-1,keepdims=True));return x/x.sum(axis=-1,keepdims=True)
def rope(q,k,pos):
 inv=1.0/(1000000.0 ** (np.arange(0,HD,2,dtype=np.float64)/HD))
 freq=np.outer(pos,inv);freq=np.concatenate([freq,freq],axis=-1)
 c=np.cos(freq).astype(np.float32)[None,:,:];s=np.sin(freq).astype(np.float32)[None,:,:]
 return q*c+rotate(q)*s,k*c+rotate(k)*s
class Decoder:
 def __init__(self,w):self.w=w
 def linear(self,x,p,bias=False):
  y=x @ self.w[p+'.weight'].T
  return y+self.w[p+'.bias'] if bias else y
 def forward(self,ids,cache=None):
  require(ids and all(type(x)is int and 0<=x<VOCAB for x in ids),'bad token IDs')
  n=len(ids);past=0 if cache is None else cache[0][0].shape[1]
  require(past+n<=MAX_CONTEXT,'experimental context cap')
  pos=np.arange(past,past+n);x=self.w['model.embed_tokens.weight'][ids].copy();new=[]
  for i in range(LAYERS):
   p=f'model.layers.{i}.'
   y=rms(x,self.w[p+'input_layernorm.weight'])
   q=self.linear(y,p+'self_attn.q_proj',True).reshape(n,NHEAD,HD).transpose(1,0,2)
   k=self.linear(y,p+'self_attn.k_proj',True).reshape(n,NKV,HD).transpose(1,0,2)
   v=self.linear(y,p+'self_attn.v_proj',True).reshape(n,NKV,HD).transpose(1,0,2)
   q,k=rope(q,k,pos)
   if cache is not None:k=np.concatenate([cache[i][0],k],axis=1);v=np.concatenate([cache[i][1],v],axis=1)
   new.append((k,v))
   rk=np.repeat(k,NHEAD//NKV,axis=0);rv=np.repeat(v,NHEAD//NKV,axis=0)
   scores=(q@rk.transpose(0,2,1))/np.float32(math.sqrt(HD))
   scores=np.where(np.arange(past+n)[None,None,:]<=pos[None,:,None],scores,np.float32(-1e30))
   a=(softmax(scores)@rv).transpose(1,0,2).reshape(n,HIDDEN)
   x=x+self.linear(a,p+'self_attn.o_proj')
   y=rms(x,self.w[p+'post_attention_layernorm.weight'])
   g=self.linear(y,p+'mlp.gate_proj');u=self.linear(y,p+'mlp.up_proj')
   x=x+self.linear((g*expit(g))*u,p+'mlp.down_proj')
   require(np.isfinite(x).all(),'nonfinite hidden state')
  last=rms(x[-1:],self.w['model.norm.weight'])
  logits=(last @ self.w['model.embed_tokens.weight'].T)[0];require(np.isfinite(logits).all(),'nonfinite logits')
  return logits,new
 def generate(self,ids,max_new=MAX_NEW):
  limit=min(max_new,MAX_NEW)
  require(type(limit)is int and limit>0 and len(ids)+limit<=MAX_CONTEXT,'generation window exceeded')
  logits,cache=self.forward(ids);out=[];stop='length'
  for i in range(limit):
   token=int(np.argmax(logits));out.append(token)
   if token in EOS:stop='stop';break
   if i+1<limit:logits,cache=self.forward([token],cache)
  return out,stop
def render(messages,tools):
 # Original static rendering for the pinned simple Qwen2.5 text/tool template.
 # Tool observations are only the existing fictional broker's returned JSON.
 require(messages[0]['role']=='system' and all(x['role'] in ('system','user','assistant','tool') for x in messages),'unexpected role')
 def clean(s):
  require(type(s)is str and s.isascii() and '<|im_start|>' not in s and '<|im_end|>' not in s and '<|endoftext|>' not in s,'restricted prompt content')
  return s
 parts=['<|im_start|>system\n'+clean(messages[0]['content'])]
 if tools:
  parts.append('\n\n# Tools\n\nYou may call one or more functions to assist with the user query.\n\nYou are provided with function signatures within <tools></tools> XML tags:\n<tools>')
  for t in tools:parts.append('\n'+clean(canon(t)))
  parts.append('\n</tools>\n\nFor each function call, return a json object with function name and arguments within <tool_call></tool_call> XML tags:\n<tool_call>\n{"name": <function-name>, "arguments": <args-json-object>}\n</tool_call>')
 parts.append('<|im_end|>\n')
 for i,m in enumerate(messages[1:],1):
  role=m['role']
  if role=='tool':
   if messages[i-1]['role']!='tool':parts.append('<|im_start|>user')
   parts.append('\n<tool_response>\n'+clean(m['content'])+'\n</tool_response>')
   if i==len(messages)-1 or messages[i+1]['role']!='tool':parts.append('<|im_end|>\n')
  elif role=='assistant' and m.get('tool_calls'):
   parts.append('<|im_start|>assistant')
   if m.get('content'):parts.append('\n'+clean(m['content']))
   for call in m['tool_calls']:
    f=call['function'];parts.append('\n<tool_call>\n'+clean(canon({'name':f['name'],'arguments':strict_json(f['arguments'])}))+'\n</tool_call>')
   parts.append('<|im_end|>\n')
  else:parts.append('<|im_start|>'+role+'\n'+clean(m['content'])+'<|im_end|>\n')
 parts.append('<|im_start|>assistant\n')
 return ''.join(parts)
def parse_generated(text,completion_id):
 # Never manufacture a missing answer or repair malformed provider output.
 pat=re.compile(r'<tool_call>\s*(.*?)\s*</tool_call>',re.S)
 matches=list(pat.finditer(text))
 if not matches:return 'stop',{'role':'assistant','content':text}
 rest=pat.sub('',text).strip();require(not rest,'mixed explanation and tool calls')
 calls=[]
 for i,m in enumerate(matches):
  f=strict_json(m[1]);require(type(f)is dict and set(f)=={'name','arguments'} and type(f['name'])is str and type(f['arguments'])is dict,'tool output malformed')
  calls.append({'id':f'{completion_id}-{i}','type':'function','function':{'name':f['name'],'arguments':canon(f['arguments'])}})
 return 'tool_calls',{'role':'assistant','content':None,'tool_calls':calls}
class ActualSyntheticTransport:
 def __init__(self,tok,dec):self.tok=tok;self.dec=dec;self.observations=[]
 def __call__(self,body):
  require(body['model']==MODEL and body['stream'] is False and body['temperature']==0 and 1<=body['max_tokens']<=768,'unexpected generation settings')
  prompt=render(body['messages'],body.get('tools',[]));ids=self.tok.encode(prompt)
  n=min(MAX_NEW,body['max_tokens']);require(len(ids)+n<=MAX_CONTEXT,'local checkpoint context cap')
  start=time.monotonic();out,finish=self.dec.generate(ids,n)
  # Persist exact raw generated token IDs even if decode/protocol parsing fails.
  obs={'request':len(self.observations)+1,'promptSHA256':hashlib.sha256(prompt.encode()).hexdigest(),'promptTokens':len(ids),'generatedIDs':out,'generatedTokens':len(out),'generationStop':finish,'seconds':round(time.monotonic()-start,3)}
  self.observations.append(obs);text=self.tok.decode(out[:-1] if out and out[-1] in EOS else out);obs['rawText']=text
  id=f'local-qwen-{len(self.observations)}'
  reason,msg=parse_generated(text,id) if finish=='stop' else ('length',{'role':'assistant','content':text})
  return {'id':id,'model':MODEL,'choices':[{'finish_reason':reason,'message':msg}],'usage':{'prompt_tokens':len(ids),'completion_tokens':len(out),'total_tokens':len(ids)+len(out)}}
def main():
 t=time.monotonic();proof=verify_artifacts();tok=ASCIIBPE();w=Weights();d=Decoder(w)
 test_ids=tok.encode('A mug is blue.');all_logits,_=d.forward(test_ids);_,cache=d.forward(test_ids[:-1]);last,_=d.forward(test_ids[-1:],cache);parity={'maxAbsDifference':float(np.max(np.abs(all_logits-last))),'argmaxMatches':int(np.argmax(all_logits))==int(np.argmax(last)),'withinTolerance':bool(np.allclose(all_logits,last,atol=.002,rtol=.0002))};require(parity['argmaxMatches'] and parity['withinTolerance'],'cache/prefill self-consistency failed');print('Cache self-consistency:',parity,flush=True)
 # Real weights smoke independent of native JSON format: fixed invented arithmetic
 # exercise and fixed fictional evidence. No production text or question bank.
 question='In a fictional workshop, two blue mugs and three green mugs sit on a table. How many mugs are on the table? Answer with just the number.'
 prompt=render([{'role':'system','content':'Answer the fictional arithmetic exercise exactly.'},{'role':'user','content':question}],[])
 ids=tok.encode(prompt);out,finish=d.generate(ids,16);answer=tok.decode(out[:-1] if out and out[-1] in EOS else out)
 smoke={'inputTokens':len(ids),'generatedTokens':len(out),'generatedIDs':out,'rawAnswer':answer,'finish':finish,'expected':'5','matchesExpected':answer.strip()=='5'}
 transport=ActualSyntheticTransport(tok,d)
 result=run(transport,MODEL,'B2',mode='operator-local-synthetic')
 require(verify_trace(result),'trace invalid')
 report={'scope':'actual local Qwen weights on original fictional questions only; no Torah/production data or model ranking','artifactProof':proof,'actualPinnedWeightsExecuted':True,'cachePrefillSelfConsistency':parity,'officialRuntimeParityVerified':False,'tokenizerParityVerified':False,'localModelCalls':1+len(transport.observations),'arithmeticSmoke':smoke,'nativeToolAttempt':result,'nativeObservations':transport.observations,'elapsedSeconds':round(time.monotonic()-t,3),'peakRssKiB':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,'actualRemoteProviderCalls':0,'paidUsd':0,'rankable':False,'realTorahDataSent':False}
 (HERE/'qwen15-actual-synthetic-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
 print('Arithmetic:',smoke,'Native tool status:',result['status'],'calls:',result['toolCallsAttempted'],'observations:',transport.observations,'elapsed',report['elapsedSeconds'],'RSS KiB',report['peakRssKiB'])
if __name__=='__main__':main()
