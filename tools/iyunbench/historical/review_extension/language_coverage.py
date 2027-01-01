"""All 139 paired authoring prompts and private retrieval-only diagnostic.
Translations are dependent, unapproved variants, not independent test items."""
import json,re,sys,collections,hashlib,time
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'leviathan-context-retrieval'))
from context_retrieval import ContextSearch,old,require

def build_pairs():
 original=old.unique(old.load('packets')['items']+old.load('domain')['items'])
 base={x['baseId']:x['he'] for x in old.load('hebrew_pairs')['items']}
 base.update({x['id']:x['questionHebrewDraft'] for x in old.load('domain')['items']})
 rows=[line.split('\t',1) for line in Path('hebrew-new.tsv').read_text().splitlines()]
 require(len(rows)==78 and len({r[0] for r in rows})==78,'missing/duplicate Hebrew draft')
 new=dict(rows);require(not set(base)&set(new),'overwritten existing paired draft')
 allhe={**base,**new}
 require(set(allhe)==set(original) and len(allhe)==139,'pair coverage mismatch')
 pairs=[]
 for i,q in original.items():
  he=allhe[i];en=q.get('question',q.get('questionEnglish'))
  require(len(re.findall('[א-ת]',he))>=20 and he!=en,'invalid Hebrew draft')
  pairs.append({'id':i,'questionEnglish':en,'questionHebrewDraft':he,'questionSHA256':hashlib.sha256(en.encode()).hexdigest(),'variantGroup':i,'newVariant':i in new,'sourceFamily':q['sourceFamily'],'expertTranslationApproved':False,'modelFacing':False,'independentQuestion':False,'answerLanguageReviewRequired':('translate' in en.lower() or 'translation' in en.lower())})
 Path('all-paired-hebrew-drafts.json').write_text(json.dumps({'scope':'139 paired English/Hebrew draft variants, no independent questions or approval','totalPairs':len(pairs),'oldPairs':len(base),'newPairs':len(new),'items':pairs},ensure_ascii=False,indent=2)+'\n')
 return original,pairs

def evaluate():
 original,pairs=build_pairs();baseline=json.loads((ROOT/'leviathan-context-retrieval/retrieval-evaluation.json').read_text())
 by={x['id']:x for x in baseline['records']}
 rank=ContextSearch();start=time.monotonic();results=[]
 try:
  for p in pairs:
   i=p['id'];q=original[i];expected=set()
   for seg in old.segments(q):
    if seg['file'] in rank.search.excluded:continue
    if rank.search.db.execute('select 1 from segments where file_hash=? and seg_hash=? and coord=?',(seg['file'],seg['seg'],json.dumps(seg['coord']))).fetchone():
     expected.add(old.identity(seg['file'],seg['seg'],seg['coord']))
   if not expected or i not in by:continue
   require(by[i]['targets']==len(expected),'same target count required')
   res=rank.rank(p['questionHebrewDraft']);he=old.hits(res['results'],expected)
   results.append({'id':i,'newVariant':p['newVariant'],'targets':len(expected),'english':by[i]['english']['new'],'hebrew':he,'modelFacing':False})
  def metric(rows,lang):
   x=[r[lang] for r in rows]
   return {'n':len(x),'hitAt10':sum(r['hitRank'] is not None for r in x),'hitAt1':sum(r['hitRank']==1 for r in x),'meanCoverageAt10':round(sum(r['coverage'] for r in x)/len(x),6) if x else None}
  groups={'all':results,'oldPairs':[r for r in results if not r['newVariant']],'newPairs':[r for r in results if r['newVariant']]}
  report={'scope':'visible authoring candidate-location diagnostic; no gold or model scores; Hebrew prompts are dependent','totalPairs':len(pairs),'measured':len(results),'notMeasured':len(pairs)-len(results),'metrics':{g:{lang:metric(rows,lang) for lang in ['english','hebrew']} for g,rows in groups.items()},'modelCalls':0,'rankable':False,'elapsedSeconds':round(time.monotonic()-start,2),'records':results}
  Path('paired-retrieval-diagnostic.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print({k:v for k,v in report.items() if k!='records'})
 finally:rank.close()
if __name__=='__main__':evaluate()
