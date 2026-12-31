import assert from 'node:assert/strict';
import { filterDafCommentaryRights } from '../../scripts/lib/daf-commentary-rights.mjs';
const doc={sources:{rashi:'generic PD',tosafot:'generic PD'},dapim:[
  {rashi:[{text:'r',en:'r-en',enCredit:'credit'}],tosafot:[{text:'t'}]},
  {rashiName:'RASHBAM',rashi:[{text:'rb'}],tosafot:[{text:'t2'}]},
]};
const bookIndex={'Rashi on Example':'r','Rashbam on Example':'rb','Tosafot on Example':'t'};
const bookRights={
  r:{action:'strip-en',he:{present:true,allowed:true,edition:'Exact',license:'CC-BY-SA',source:'https://example.org',class:'open'},en:{allowed:false}},
  rb:{action:'ship',he:{present:true,allowed:true,edition:'Exact RB',license:'Public Domain',class:'open'},en:{allowed:true}},
  t:{action:'withhold',he:{present:true,allowed:false,license:'unknown; Public Domain',class:'unknown'}},
};
const result=filterDafCommentaryRights(doc,'Example',bookIndex,bookRights);
assert.equal(result.removed,2);
assert.equal(doc.dapim[0].rashi[0].en,undefined);
assert.equal(doc.dapim[0].rashi.length,1);
assert.equal(doc.dapim[1].rashiName,'RASHBAM');
assert.deepEqual(doc.dapim.map(d=>d.tosafot),[[],[]]);
assert.equal(doc.sources.tosafot,null);
assert.match(doc.sources.rashi,/Exact.*CC-BY-SA/);
assert.match(doc.sources.rashi,/Exact RB.*Public Domain/);
const noIndex={sources:{rashi:'generic PD'},dapim:[{rashi:[{text:'r'}],tosafot:[]}]};
assert.equal(filterDafCommentaryRights(noIndex,'Example',{},{}).removed,1);
assert.deepEqual(noIndex.dapim[0].rashi,[]);
console.log('Daf commentary rights tests passed');
