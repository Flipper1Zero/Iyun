"""Build private question-only author/reviewer contracts with explicit task tracks.
No reference answer, source passage, or license approval is generated or exported.
Question authors must review wording and canonical references before use.
"""
import json,csv
from pathlib import Path
from integrated import load,unique,segments,pin,require,identity
def main():
    path=Path(__file__).parent
    q=unique(load('packets')['items']+load('domain')['items'])
    report=json.load(open(path/'integration-report.json'))
    rows=unique(report['rows']);require(set(rows)==set(q),'question alignment')
    contracts=[]
    for i,item in q.items():
        row=rows[i];question=item.get('question',item.get('questionEnglish'))
        require(row['questionSHA256']==__import__('hashlib').sha256(question.encode()).hexdigest(),'question pin mismatch')
        locators=[]
        # Explicit task scope can be disclosed to a model only after review, only
        # in the reference-supplied track. Raw array positions are not canonical refs.
        if 'sources' in item:
            for s in item['sources']:
                locations=[{'candidateCanonicalRef':x.get('ref'),'candidateSectionRef':x.get('candidateSectionRef'),'rawCoordinates':x['rawCoordinates'],'segmentSHA256':x['sha256']} for x in s['segments']]
                locators.append(dict(title=s['title'],edition=s['edition'],candidateDigest=s['sha256'],coordinateKind='targeted-section-array' if s.get('note') else 'full-edition-array',locations=locations))
        else:
            for s in item['sourceSegments']:
                locators.append(dict(title=s['title'],edition=s['edition'],candidateDigest=s['fileSHA256'],coordinateKind='full-edition-array',locations=[{'candidateCanonicalRef':None,'candidateSectionRef':None,'rawCoordinates':s['rawCoordinates'],'segmentSHA256':s['segmentSHA256']}]))
        canonical_review=any(not (z.get('candidateCanonicalRef') or z.get('candidateSectionRef')) for x in locators for z in x['locations'])
        tracks={
          'closed_book':{'status':'review required','question':question,'sourceLocatorsExposed':False,'sourceTextExposed':False,'selfContainmentRequired':True},
          'reference_supplied':{'status':'review required','question':question,'proposedLocatorMetadata':locators,'sourceTextExposed':False,'canonicalRefVerificationRequired':True,'directive':'Locate the specified passage(s) in the approved library, then answer. Qualify unavailable evidence.'},
          'natural_search':{'status':'review required','question':question,'sourceLocatorsExposed':False,'sourceTextExposed':False,'selfContainmentRequired':True,'directive':'Find relevant sources in the approved library without answer-key hints.'},
          'oracle_evidence':{'status':'review required','question':question,'sourceTextExposed':False,'directive':'Reviewer must select minimum sufficient approved evidence; do not expose the gold answer or rubric.'}}
        c=dict(id=i,questionPin=row['questionSHA256'],packetPin=row['packetPin'],candidateWindowStatus=row['windowPlan']['status'],requiresSelfContainmentReview=row['needsPromptSelfContainmentReview'],rawOrUnverifiedRefsPresent=canonical_review,requiredExpertChecks=['question factual and linguistic correctness','candidate exact reference and edition','essential evidence sufficiency','allowed alternative interpretations and machloket','critical factual and attribution error rubric','approve separate track wording','blind-family contamination review'],tracks=tracks,reviewerAssignments={k:None for k in ('rights','source','language','firstTorah','secondTorah','adjudicator')},approved=False,modelFacing=False)
        contracts.append({**c,'contractPin':pin(c)})
    result={'scope':'private author/reviewer drafts; no model-facing approval, no hidden gold, no source passage text','count':len(contracts),'trackContracts':len(contracts)*4,'rawOrUnverifiedReferenceQuestions':sum(x['rawOrUnverifiedRefsPresent'] for x in contracts),'records':contracts,'rankable':False,'approved':0}
    (path/'private-question-review-contracts.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print({k:v for k,v in result.items() if k!='records'})
if __name__=='__main__':main()
