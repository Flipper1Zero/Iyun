# weights kept as 8-bit numbers with one scale per output channel, turned back to 32-bit when the model is opened
import sys
import onnx, numpy as np
from onnx import numpy_helper as H,helper,TensorProto as T
m=onnx.load(sys.argv[1]);g=m.graph;new=[];nodes=[]
for t in g.initializer:
    a=H.to_array(t)
    if a.dtype!=np.float32 or a.size<512: new.append(t);continue
    if a.ndim>1:
        s=np.abs(a).reshape(a.shape[0],-1).max(1)/127;s[s==0]=1;s=s.reshape((-1,)+(1,)*(a.ndim-1)).astype(np.float32)
        q=np.round(a/s).astype(np.int8);new+= [H.from_array(q,t.name+'_q'),H.from_array(s,t.name+'_s')]
        nodes+=[helper.make_node('Cast',[t.name+'_q'],[t.name+'_f'],to=T.FLOAT),helper.make_node('Mul',[t.name+'_f',t.name+'_s'],[t.name])]
    else: new.append(t)
del g.initializer[:];g.initializer.extend(new);old=list(g.node);del g.node[:];g.node.extend(nodes+old)
onnx.checker.check_model(m);onnx.save(m,sys.argv[2]);print(len(nodes)//2,'tensors')
