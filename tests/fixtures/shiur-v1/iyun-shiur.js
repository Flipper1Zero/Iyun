// The shared rules for time and words. The same file runs in the browser and in Node, so both sides give the same answer.
(function(root){'use strict';
 // A part is original [from,to) and clean [at, at+to-from). Between two parts there is a join: soft quiet that has no original time.
 var len=function(c){return c.to-c.from};
 function toOriginal(Z,t){var c=Z.clean[0];Z.clean.forEach(function(x){if(t>=x.at)c=x});return Math.min(c.to,c.from+Math.max(0,t-c.at))} // inside a join: the end of the part before it
 function toClean(Z,o){for(var i=0;i<Z.clean.length;i++){var c=Z.clean[i];if(o<c.from)return{t:c.at,cut:true};if(o<c.to)return{t:c.at+o-c.from,cut:false}}var l=Z.clean[Z.clean.length-1];return{t:l.at+len(l),cut:o>l.to}} // taken out: the next thing that can be heard
 // "The last n seconds" is always n seconds of the ORIGINAL recording. parts is what of it is still in the clean sound
 // a line may be shown only when the words it is based on were finished. pending: there is one he is still in the middle of
 function linesBy(Z,from,to){var L=Z.lines.filter(function(l){return l.a<to&&l.b>from}),ok=L.filter(function(l){return l.from.said[1]<=to+.001});return{lines:ok,pending:ok.length<L.length}}
 function last(Z,now,n){var to=toOriginal(Z,now),from=Math.max(0,to-n),parts=[],heard=0,L=linesBy(Z,from,to);Z.clean.forEach(function(c){var a=Math.max(from,c.from),b=Math.min(to,c.to);if(b-a>.001){parts.push({from:a,to:b,at:c.at+a-c.from,until:c.at+b-c.from});heard+=b-a}});return{from:from,to:to,parts:parts,cut:Math.max(0,to-from-heard),pending:L.pending,words:Z.words.filter(function(w){return w.b>from&&w.a<to}),lines:L.lines}}
 // the other choice: n seconds of the clean sound, which can reach further back in the original
 function lastClean(Z,now,n){var a=Math.max(0,now-n),from=toOriginal(Z,a),to=toOriginal(Z,now),L=linesBy(Z,from,to);return{pending:L.pending,at:a,until:now,from:from,to:to,words:Z.words.filter(function(w){return w.b>from&&w.a<to}),lines:L.lines}}
 function lostAt(Z,now){var o=toOriginal(Z,now),k=null;Z.lost.forEach(function(c){if(c.a<=o+.001)k=c});return k}
 // May the words of this page be lit up? Only when the reader has exactly the text the shiur was matched to
 function pageOk(Z,page,daf,IA){var p=Z.text.pages.filter(function(x){return x.page===page})[0];return!!p&&p.textHash===IA.textHash(daf)&&IA.tokenKeys(daf).length===p.m+p.g}
 // a learner's note belongs to a moment of one recording, not to one version of the page
 function noteAt(Z,now){return{recordingSha256:Z.recording.sha256,at:Math.round(toOriginal(Z,now)*1000)/1000}}
 function placeNote(Z,n){if(n.recordingSha256!==Z.recording.sha256)return null;return toClean(Z,n.at)}
 var api={noteAt:noteAt,placeNote:placeNote,toOriginal:toOriginal,toClean:toClean,last:last,lastClean:lastClean,lostAt:lostAt,pageOk:pageOk};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.IYUN_SHIUR=api})(typeof window!=='undefined'?window:this);
