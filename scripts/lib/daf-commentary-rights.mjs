// The daf builder copies commentary from generated book records. The copied
// layer inherits the exact book's rights decision, not a generic Vilna label.
export function filterDafCommentaryRights(doc, title, bookIndex, bookRights) {
  const kinds=['Rashi','Rashbam','Tosafot'];
  const info=Object.fromEntries(kinds.map(kind=>{
    const bookTitle=kind+' on '+title,slug=bookIndex[bookTitle],d=bookRights[slug];
    const allowed=!!(d&&['ship','strip-en'].includes(d.action)&&d.he?.present&&d.he.allowed);
    const credit=allowed?[bookTitle,d.he.edition,d.he.license,d.he.source].filter(Boolean).join(' — '):null;
    return [kind,{title:bookTitle,action:d?.action??'not-indexed',allowed,
      englishAllowed:allowed&&d.action==='ship'&&!!d.en?.allowed,credit,licenseClass:d?.he?.class??'unknown'}];
  }));
  let changed=false,removed=0;
  const seen=new Set();
  for(const daf of doc.dapim) {
    for(const [key,kind] of [['rashi',daf.rashiName==='RASHBAM'?'Rashbam':'Rashi'],['tosafot','Tosafot']]) {
      const list=daf[key]||[],item=info[kind];
      if(!list.length) continue;
      if(!item.allowed) {
        removed+=list.length;daf[key]=[];changed=true;
        if(key==='rashi'&&daf.rashiName) delete daf.rashiName;
      } else {
        seen.add(kind);
        if(!item.englishAllowed) for(const c of list) if(c.en||c.enCredit) {
          delete c.en;delete c.enCredit;changed=true;
        }
      }
    }
  }
  for(const [key,group] of [['rashi',['Rashi','Rashbam']],['tosafot',['Tosafot']]]) {
    const credit=group.filter(kind=>seen.has(kind)).map(kind=>info[kind].credit).join('; ')||null;
    if(doc.sources[key]!==credit) { doc.sources[key]=credit;changed=true; }
  }
  return {changed,removed,decisions:info,publishedKinds:[...seen]};
}
