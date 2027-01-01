"""Additional exact historical PD editions: independently matched official Sefaria digitization catalog + export metadata.
Owner scope: private local model development only. No new raw source fetch or broader permissions.
"""
from local_torah_pilot import ROOT,REST,sha,require,windows,search_view,SCOPES
import json
from collections import Counter
CATALOG=ROOT/'pilot/catalog-edition-allowlist.json'
def _private_file(name, digest, default):
    import hashlib, json, os
    from pathlib import Path
    base=os.environ.get("IYUN_PRIVATE_DATA")
    if not base:return default
    p=Path(base)/name
    if not p.is_file() or p.is_symlink():return default
    raw=p.read_bytes()
    if hashlib.sha256(raw).hexdigest()!=digest:raise ValueError("private experiment manifest changed")
    return json.loads(raw)
ANCHORS=_private_file("private-catalog-anchors.json", "fd0244c3db468f63610e1cc9f811e44b83b1551c70ad24ff5a29e207e3fdb2da", {})
ANCHORS={k:(v[0],[(tuple(a),b,c) for a,b,c in v[1]]) for k,v in ANCHORS.items()}

def flatten(x,path=()):
 if type(x)is str:
  if x.strip():yield path,x
 elif type(x)is list:
  for i,v in enumerate(x):yield from flatten(v,(*path,i))
 else:raise ValueError('invalid nested source leaf')
def allowed_rows(manifest,catalog):
 require(catalog['publisherCatalog']=='https://www.sefaria.org/digitized-by-sefaria' and catalog['exportLicense']=='https://github.com/Sefaria/Sefaria-Export/blob/master/LICENSE.md' and catalog['edition']=='Mishnah, ed. Romm, Vilna 1913' and catalog['language']=='Hebrew','publisher catalog scope invalid')
 known={t:catalog['edition'] for t in catalog['titles']};require(len(known)==58 and all(t.startswith('Boaz on Mishnah ') or t=='Boaz on Pirkei Avot' for t in known),'catalog title scope mismatch');require(catalog['additionalTitle']=='Keter Shem Tov' and catalog['additionalEdition']=='Keter Shem Tov, Zalkevo 1794-5','additional edition mismatch');known[catalog['additionalTitle']]=catalog['additionalEdition']
 others=catalog.get('otherExactCatalogEditions',[]);require(len(others)==27,'unexpected other catalog edition count')
 known_other={'Ibn Ezra on Esther':'Kol Sason, Krotoschin, 1840','Haggahot of Radal on Sefer HaParnas':'Sefer ha-Parnas, Vilna, 1891',"Haggahot Ya'avetz on Tractate Semachot":'Talmud Bavli, Vilna 1883 ed.','Malbim on Deuteronomy':'Mikraei Kodesh, Vilna, 1891 -- Torah Ohr'}
 for r in others:
  t=r['title'];e=r['edition'];require(t not in known and ((t.startswith('Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud ') and e=='Piotrków, 1898-1900') or known_other.get(t)==e),'other catalog edition mismatch');known[t]=e
 out=[];held=[]
 for title,edition in sorted(known.items()):
  rows=[r for r in manifest['entries'] if r['title']==title and r['edition']==edition and r['side']=='hebrew']
  if len(rows)!=1:held.append({'title':title,'edition':edition,'reason':'missing or nonunique exact catalog edition'});continue
  r=rows[0]
  if r.get('status')!='staged_unapproved' or r.get('authorizedForBenchmark') is not False or r.get('originDiscrepancy') is not False or r.get('license')!='Public Domain' or r.get('licenseHint')!='Public Domain':held.append({'title':title,'edition':edition,'reason':'metadata/license/origin/eligibility mismatch'});continue
  h=r.get('sha256');require(type(h)is str and len(h)==64 and r.get('packet')==h+'.json','bad packet digest');p=REST/'iyunbench-v9/private-full-corpus'/r['packet'];raw=p.read_bytes();require(sha(raw)==h and len(raw)==r['bytes'],'source pin mismatch');j=json.loads(raw)
  if (j.get('title'),j.get('versionTitle'),j.get('language'),j.get('license'),j.get('versionSource'))!=(title,edition,'he','Public Domain',r['sourceOrigin']):held.append({'title':title,'edition':edition,'reason':'embedded exact edition metadata mismatch'});continue
  # Official catalog explicitly lists the historical Hebrew edition; official export identifies its per-version PD license.
  scope={'title':title,'edition':edition,'sourceSHA256':h,'sourceLocator':r['sourceOrigin'],'sourceURL':r['sourceURL'],'publisherCatalog':catalog['publisherCatalog'],'exportLicense':catalog['exportLicense'],'publisherRightsHelp':catalog['licenseHelp'],'declaredLicense':'Public Domain','privateLocalDevelopmentOnly':True,'trainingAllowed':False,'remoteTransferAllowed':False,'publicationAllowed':False,'goldApproved':False,'rankable':False,'leafCount':sum(1 for _ in flatten(j['text']))}
  out.append((scope,j))
 return out,held

def prepare_catalog():
 require(bool(ANCHORS),"private exact anchor manifest missing")
 m=json.loads((REST/'iyunbench-v9/reports/full-library-private-manifest.json').read_text());cat=json.loads(CATALOG.read_text());allowed,held=allowed_rows(m,cat);scopes=[];docs=[]
 for scope,j in allowed:
  scopes.append(scope);case,expected=ANCHORS.get(scope['title'],('SOURCE:'+scope['sourceSHA256'][:16],[]))
  for coords,s in flatten(j['text']):
   segsha=sha(s)
   for a,b,t in windows(s):
    id=case+':'+':'.join(map(str,coords))+f':{a}:{b}';docs.append({'id':id,'case':case,'title':scope['title'],'sourceSHA256':scope['sourceSHA256'],'coords':list(coords),'span':[a,b],'segmentSHA256':segsha,'quoteSHA256':sha(t),'raw':t,'view':search_view(t),'expectedAnchorIndexes':[i for i,(c,l,r) in enumerate(expected) if coords==c and a<=l and r<=b]})
 require(len({d['id'] for d in docs})==len(docs),'duplicate window id')
 for title,(case,anchors) in ANCHORS.items():
  require({n for d in docs if d['case']==case for n in d['expectedAnchorIndexes']}==set(range(len(anchors))),'anchor coverage mismatch')
 return scopes,held,docs
if __name__=='__main__':
 scopes,held,docs=prepare_catalog();out={'scope':'only exact catalog match and staged publisher PD verified; private local development, no permission beyond user scope; not legal advice','ownerApproval':'2027-01-01 07:25:16 ET','sources':scopes,'held':held,'totalSources':len(scopes),'leaves':sum(s['leafCount'] for s in scopes),'windows':len(docs),'originalSourceManifestUnchanged':True,'goldApproved':0,'rankable':False,'paidUsd':0};(ROOT/'pilot/catalog-source-scope-report.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n');print({k:v for k,v in out.items() if k not in ('sources','held')});print(held)
