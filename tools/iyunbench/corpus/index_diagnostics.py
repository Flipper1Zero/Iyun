"""Structural lookup diagnostics on private review data, not relevance or model evaluation."""
import sqlite3,json,pathlib,collections
ROOT=pathlib.Path(__file__).resolve().parent.parent
def main():
    d=sqlite3.connect('file:'+str(ROOT/'reports/private-review-index.sqlite3')+'?mode=ro',uri=True)
    x=json.load(open(ROOT/'reports/private-review-packets.json'))
    checked=0;missing=[];bygen=collections.Counter()
    for q in x['items']:
        for s in q['sources']:
            if s['edition']!='Wikisource Talmud Bavli':continue
            for segment in s['segments']:
                c=json.dumps(segment['rawCoordinates'])
                row=d.execute('SELECT candidate_ref,seg_hash,codepoints FROM segments WHERE file_hash=? AND coord=?',(s['sha256'],c)).fetchone()
                checked+=1
                if row!=(segment['ref'],segment['sha256'],len(segment['text'])):missing.append({'question':q['id'],'ref':segment['ref']})
                else:bygen[s['title']]+=1
    result={'kind':'private structural source index lookup diagnostic; no semantic/model score','checkedBavliSegmentOccurrences':checked,'exactRefHashLengthMatches':checked-len(missing),'mismatches':missing,'titleCounts':dict(bygen),'sourceAuthorized':0,'gold':0}
    (ROOT/'reports/index-diagnostics.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print({k:v for k,v in result.items() if k!='titleCounts'})
    if missing:raise SystemExit('source index mismatch')
if __name__=='__main__':main()
