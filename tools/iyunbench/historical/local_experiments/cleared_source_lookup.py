"""Owner-scoped exact source lookup. Private local dev tool, not public/production, no answer generation.
Raw coordinate labels stay raw; source or title aliases are not independently canonical citations.
"""
from catalog_pd_scope import allowed_rows,flatten,CATALOG
from local_torah_pilot import ROOT,REST,permitted,SCOPES,sha,require
import json

def identity_scope():
 m=json.loads((REST/'iyunbench-v9/reports/full-library-private-manifest.json').read_text());cat=json.loads(CATALOG.read_text());extra,held=allowed_rows(m,cat);require(not held,'catalog source holds')
 result={}
 for case in SCOPES:
  j,s=permitted(case,m);result[s['sourceSHA256']]=(s,j)
 for s,j in extra:
  require(s['sourceSHA256'] not in result,'duplicate source digest');result[s['sourceSHA256']]=(s,j)
 return result
class ClearedSourceLookup:
 def __init__(self):self._scope=identity_scope();self._records={}
 def lookup(self,digest,coords,start,end):
  require(type(digest)is str and digest in self._scope,'source not in owner-scoped verified PD set')
  require(type(coords)is list and 1<=len(coords)<=8 and all(type(x)is int and x>=0 for x in coords),'invalid raw coordinates')
  s,j=self._scope[digest];x=j['text']
  for i in coords:
   require(type(x)is list and i<len(x),'coordinate out of range or not a leaf');x=x[i]
  require(type(x)is str and x.strip(),'coordinate not a nonempty exact source leaf')
  require(type(start)is int and type(end)is int and 0<=start<end<=len(x) and end-start<=1500,'invalid exact quote bounds')
  raw=x[start:end]
  return {'sourceSHA256':digest,'title':s['title'],'edition':s['edition'],'sourceOrigin':s.get('sourceOrigin',s.get('sourceLocator')),'declaredLicense':'Public Domain','rawCoordinates':coords,'segmentSHA256':sha(x),'start':start,'endExclusive':end,'quoteSHA256':sha(raw),'quote':raw,'verifiedExactBytes':True,'canonicalReferenceIndependentlyVerified':False,'sourceScope':'private local development only','semanticAnswer':None}
 def search_exact(self,phrase,maximum=20,digest=None):
  require(type(phrase)is str and 5<=len(phrase)<=120 and phrase.strip()==phrase and '\x00' not in phrase,'literal phrase length')
  require(type(maximum)is int and 1<=maximum<=20,'result cap');require(digest is None or digest in self._scope,'source not approved')
  results=[]
  for h,(scope,j) in sorted(self._scope.items()):
   if digest is not None and h!=digest:continue
   for coords,x in flatten(j['text']):
    at=0
    while True:
     pos=x.find(phrase,at)
     if pos<0:break
     if len(results)==maximum:return {'matches':results,'truncated':True,'semanticAnswer':None,'scope':'private; exact text only'}
     results.append(self.lookup(h,list(coords),pos,pos+len(phrase)));at=pos+len(phrase)
  return {'matches':results,'truncated':False,'semanticAnswer':None,'scope':'private; exact text only'}
