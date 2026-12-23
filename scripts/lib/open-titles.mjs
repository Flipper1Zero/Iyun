// takes out of the menus every entry that this copy of the library cannot open. catalog.js and catalog-directories.js feed the shelves and the search box, and the rights filter can withhold every volume of a folder
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { clientPath } = createRequire(import.meta.url)('./client-paths.cjs');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function read(text, name) {
  const win = {};
  vm.runInNewContext(text, { window: win });
  return win[name] || {};
}
// the site's own naming rule, so this never disagrees with what the reader opens
function queryRule() {
  const win = {};
  vm.runInNewContext(fs.readFileSync(clientPath(root, 'library.js'), 'utf8'), { window: win, fetch: async () => Promise.reject(Error('no network here')) });
  return win.IYUN_LIB.queryFor;
}

// -> { catalog, directories, closed: ['cat|group|name'], volumes: how many folder volumes went }
export function withoutClosed(catalogText, directoriesText, names) {
  const books = names.books || {},
    known = names.names || {},
    catalog = read(catalogText, 'IYUN_CATALOG'),
    directories = read(directoriesText, 'IYUN_DIRECTORIES');
  const queryFor = queryRule();
  // the same steps as lib.resolve in library.js
  const find = (cat, name) => {
    const q = queryFor(cat, name),
      hit = known[q];
    if (hit && !hit.missing) return hit;
    return { title: books[q] ? q : name };
  };
  const title = (cat, name) => find(cat, name).title;
  let volumes = 0;
  const kept = {};
  for (const [key, list] of Object.entries(directories)) {
    const cat = key.split('|')[0];
    kept[key] = list.filter((t) => books[t] || books[title(cat, t)]);
    volumes += list.length - kept[key].length;
  }
  const opens = (cat, group, name) => {
    // the gemara reader opens the bavli from its own files
    if (cat === 'Talmud') return true;
    const key = cat + '|' + group + '|' + name;
    if (names.unavailable && names.unavailable[key]) return false;
    if (kept[key] && kept[key].length) return true;
    if (books[title(cat, name)]) return true;
    const hit = find(cat, name);
    return !kept[key] && !!(hit.collection && (hit.children || []).some((t) => books[t]));
  };
  const closed = [];
  let cat = '',
    group = '',
    inBooks = false;
  const out = catalogText.split('\n').filter((line) => {
    let m;
    if ((m = /^  ("(?:[^"\\]|\\.)*"): \[/.exec(line))) cat = JSON.parse(m[1]);
    else if ((m = /^      "group": ("(?:[^"\\]|\\.)*")/.exec(line))) group = JSON.parse(m[1]);
    else if (/^      "books": \[/.test(line)) inBooks = true;
    else if (/^      \]/.test(line)) inBooks = false;
    else if (inBooks && (m = /^        ("(?:[^"\\]|\\.)*"),?\s*$/.exec(line))) {
      const name = JSON.parse(m[1]);
      if (!opens(cat, group, name)) {
        closed.push(cat + '|' + group + '|' + name);
        return false;
      }
    }
    return true;
  });
  // the Yerushalmi is written one group to a line, after the rest
  let late = '';
  const text = out
    .map((line) => {
      let m;
      if ((m = /^window\.IYUN_CATALOG\[("(?:[^"\\]|\\.)*")\] = \[$/.exec(line))) late = JSON.parse(m[1]);
      else if (/^\];/.test(line)) late = '';
      else if (late && (m = /^  \{group:("(?:[^"\\]|\\.)*"),books:(\[.*\])\}(,?)$/.exec(line))) {
        const g = JSON.parse(m[1]);
        const books = JSON.parse(m[2]).filter((b) => opens(late, g, b) || !closed.push(late + '|' + g + '|' + b));
        return '  {group:' + m[1] + ',books:' + JSON.stringify(books) + '}' + m[3];
      }
      return line;
    })
    .join('\n');
  // read the result back: a change in how catalog.js is written must stop the build, not quietly leave dead entries
  const left = [];
  for (const [c, groups] of Object.entries(read(text, 'IYUN_CATALOG')))
    for (const g of groups) for (const b of g.books) if (!opens(c, g.group, b)) left.push(c + '|' + g.group + '|' + b);
  const count = (o) => Object.values(o).reduce((n, gs) => n + gs.reduce((k, g) => k + g.books.length, 0), 0);
  if (left.length || count(read(text, 'IYUN_CATALOG')) + closed.length !== count(catalog))
    throw Error('Could not take unavailable titles out of catalog.js: ' + left.slice(0, 5).join(', '));
  for (const k of Object.keys(kept)) if (!kept[k].length) delete kept[k];
  return { catalog: text, directories: 'window.IYUN_DIRECTORIES = ' + JSON.stringify(kept) + ';\n', closed, volumes };
}
