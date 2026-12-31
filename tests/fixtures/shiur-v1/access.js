// May this file go to this person right now? The server asks this on EVERY request: every file, every byte range, every offline copy.
// It is only the rule. The server must read the manifest and the person from its own storage, never from the browser.
//   mayServe(manifest, {file, use, who, now})   who: 'owner' | 'tester' | 'learner' (signed in and let in by the server) | 'anyone'
//   use: 'stream' | 'offline' | 'download'      file: a name from manifest.files, or 'original'
// Anything missing, unknown or unreadable means no.
(function(root){'use strict';
 var HEX=/^[0-9a-f]{64}$/,str=function(x){return typeof x==='string'&&x.trim()!==''};
 function moment(x){return typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(x)?Date.parse(x):NaN}
 // permission that holds at this moment. Taken back is taken back, whatever the date says
 function rightsNow(M,now){var R=M.rights||{},t=moment(now);if(isNaN(t))return'the time is not known';if(R.granted!==true||!str(R.from))return'there is no permission';if(R.revoked!==null)return'the permission was taken back';if(R.until!==null){var u=moment(R.until);if(isNaN(u))return'the end of the permission cannot be read';if(t>=u)return'the permission has ended'}return''}
 function can(M,uses){var h=(M.rights&&Array.isArray(M.rights.uses))?M.rights.uses:[];for(var i=0;i<uses.length;i++)if(h.indexOf(uses[i])<0)return'the permission does not cover '+uses[i];return''}
 // people checked and approved exactly this version
 function reviewed(M){var f=(M.files||[]).filter(function(x){return x.name==='shiur.json'})[0],of=f&&f.sha256,V=M.reviews||{},N=V.names||{},T=V.torah||{},A=M.approval||{};if(!HEX.test(of||''))return'the version is not known';if(N.text!==true||N.sound!==true||!str(N.by)||N.of!==of)return'nobody checked this exact version for names in the text and in the sound';if(T.passed!==true||!str(T.by)||T.of!==of)return'no person approved the Torah in this exact version';if(A.approved!==true||!str(A.by)||A.of!==of)return'this exact version was not approved';return''}
 function mayServe(M,q){var no=function(w){return{ok:false,why:w}},w;if(!M||!q)return no('nothing was asked');if(['owner','tester','learner','anyone'].indexOf(q.who)<0)return no('the person is not known');if(['stream','offline','download'].indexOf(q.use)<0)return no('the use is not known');
  var orig=q.file==='original';if(!orig&&!(M.files||[]).some(function(f){return f.name===q.file}))return no('there is no such file');
  if(!M.rights||M.rights.revoked!==null)return no('the permission was taken back');
  if(q.who==='owner')return{ok:true,why:''};
  if((w=rightsNow(M,q.now)))return no(w);
  if((w=can(M,orig?['store','stream_original']:q.file==='shiur.json'?['store','show_text','explain']:['store','stream'])))return no(w);
  if(q.use!=='stream'&&(w=can(M,[q.use])))return no(w);
  if(orig&&q.who==='anyone')return no('the original is only for people who were let in');
  if(q.who==='tester')return{ok:true,why:''};
  if(M.audience!=='people'&&M.audience!=='public')return no('it is private');
  if(M.audience==='people'&&q.who!=='learner')return no('it is only for people who were let in');
  if((w=reviewed(M)))return no(w);
  if(orig&&M.reviews.names.original!==true)return no('nobody listened to the original for names');
  return{ok:true,why:''}}
 var api={mayServe:mayServe,rightsNow:rightsNow,reviewed:reviewed,can:can,moment:moment};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.IYUN_SHIUR_ACCESS=api})(typeof window!=='undefined'?window:this);
