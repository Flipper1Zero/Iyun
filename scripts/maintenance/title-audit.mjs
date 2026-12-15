// Read-only inventory of every built edition. A display mapping is not editorial approval.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const window={};
vm.runInNewContext(fs.readFileSync(path.join(root,'src/js/catalog.js'),'utf8'),{window});
const index=JSON.parse(fs.readFileSync(path.join(root,'texts/names.json'),'utf8'));
const D=window.IYUN_DISPLAY;
const rows=Object.keys(index.books||{}).sort().map(canonical=>({canonical,display:D.title(canonical),aliases:D.names(canonical),editorial:'unreviewed'}));
const collisions=new Map();
for(const row of rows) for(const alias of row.aliases){
  const key=alias.toLowerCase();
  if(!collisions.has(key))collisions.set(key,new Set());
  collisions.get(key).add(row.canonical);
}
console.log(JSON.stringify({total:rows.length,mapped:rows.filter(r=>r.display!==r.canonical).length,unchanged:rows.filter(r=>r.display===r.canonical).length,ambiguousAliases:[...collisions].filter(([,v])=>v.size>1).map(([alias,v])=>({alias,titles:[...v]})),rows},null,2));
