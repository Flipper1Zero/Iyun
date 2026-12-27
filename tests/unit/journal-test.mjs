// journal logic: cleaning, saving, filtering, streak, run: node tests/unit/journal-test.mjs
import { createRequire } from 'node:module';
const J = createRequire(import.meta.url)('../../src/js/journal.js');
let fail = 0;
const ok = (n, c) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n);
  if (!c) fail++;
};
const store = () => {
  const m = {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => (m[k] = String(v)) };
};
const s = store();
ok('empty store loads empty', J.load(s).length === 0);
s.setItem(J.KEY, '{bad');
ok('bad json loads empty', J.load(s).length === 0);
const s2 = store();
ok('empty text refused', J.save(s2, { id: 'a', date: '2026-03-01', text: '  ' }) === null);
ok('bad date refused', J.save(s2, { id: 'a', date: '2026-02-30', text: 'x' }) === null);
ok('no id refused', J.save(s2, { date: '2026-03-01', text: 'x' }) === null);
J.save(
  s2,
  { id: 'a', date: '2026-03-01', text: 'one', tags: 'Kashya, kashya, ' + 'x'.repeat(50) },
  5
);
J.save(
  s2,
  { id: 'b', date: '2026-03-02', text: 'two', tags: ['kashya', 'rashi'], place: 'Berakhot 2a' },
  6
);
J.save(s2, { id: 'c', date: '2026-03-02', text: 'three' }, 9);
const l = J.load(s2);
ok('newest date first, then newest saved', l.map((e) => e.id).join('') === 'cba');
ok('tags lowercased, unique and cut', l[2].tags.length === 2 && l[2].tags[1].length === 24);
ok('at most five tags', J.cleanTags('a,b,c,d,e,f,g').length === 5);
J.save(s2, { id: 'a', date: '2026-03-01', text: 'one edited' }, 10);
ok(
  'same id replaces',
  J.load(s2).length === 3 && J.load(s2).find((e) => e.id === 'a').text === 'one edited'
);
ok(
  'tag counts most used first',
  J.tagCounts(J.load(s2))[0].tag === 'kashya' || J.tagCounts(J.load(s2))[0].count === 1
);
ok('filter by tag', J.filter(l, { tag: 'rashi' }).length === 1);
ok(
  'filter by text and place',
  J.filter(l, { query: 'berakhot' }).length === 1 && J.filter(l, { query: 'TWO' }).length === 1
);
ok('filter with nothing returns all', J.filter(l, {}).length === 3);
ok('streak counts today and the days before', J.streak(l, '2026-03-02') === 2);
ok('streak may end yesterday', J.streak(l, '2026-03-03') === 2);
ok('streak is zero after a gap', J.streak(l, '2026-03-05') === 0);
ok(
  'text export has date, place and tags',
  /^2026-03-02 · Berakhot 2a\ntwo\nTags: kashya, rashi/m.test(
    J.toText(J.filter(l, { tag: 'rashi' }))
  )
);
J.remove(s2, 'b');
ok('remove', J.load(s2).length === 2);
const s3 = store();
for (let i = 0; i < 3; i++)
  J.save(s3, { id: 'z' + i, date: '2026-04-0' + (i + 1), text: 'x'.repeat(5000) });
ok('text cut to limit', J.load(s3)[0].text.length === J.LIMITS.text);
// links to texts and the map of them
const lm = {};
const ls = { getItem: (k) => lm[k] ?? null, setItem: (k, v) => (lm[k] = v) };
J.save(ls, {
  id: 'l1',
  date: '2026-04-01',
  text: 'a',
  link: 'gemara.html?tractate=Berakhot&daf=2a',
  linkLabel: 'Berakhot 2a',
});
J.save(ls, {
  id: 'l2',
  date: '2026-04-03',
  text: 'b',
  link: 'gemara.html?tractate=Berakhot&daf=2a',
  linkLabel: 'Berakhot 2a',
});
J.save(ls, {
  id: 'l3',
  date: '2026-04-02',
  text: 'c',
  link: 'book.html?name=Tehillim&category=Tanach&ref=1',
  linkLabel: 'Tehillim 1',
});
J.save(ls, {
  id: 'l4',
  date: '2026-04-02',
  text: 'd',
  link: 'https://example.test/x',
  linkLabel: 'Elsewhere',
});
J.save(ls, {
  id: 'l5',
  date: '2026-04-02',
  text: 'e',
  link: 'javascript:alert(1)',
  linkLabel: 'Bad',
});
const lmap = J.textMap(J.load(ls));
ok(
  'map counts entries per text, most written about first',
  lmap.length === 2 &&
    lmap[0].count === 2 &&
    lmap[0].last === '2026-04-03' &&
    lmap[1].label === 'Tehillim 1'
);
ok(
  'a link to another site or a script is dropped',
  J.load(ls)
    .filter((e) => e.id === 'l4' || e.id === 'l5')
    .every((e) => e.link === '' && e.linkLabel === '')
);
ok('text export names the linked text', /2026-04-03 · Berakhot 2a/.test(J.toText(J.load(ls))));
// visual knowledge map graph: linked texts are nodes, a shared learner tag is an edge
const gm = {};
const gs = { getItem: (k) => gm[k] ?? null, setItem: (k, v) => (gm[k] = v) };
J.save(gs, {
  id: 'g1',
  date: '2026-04-01',
  text: 'a',
  link: 'gemara.html?tractate=Berakhot&daf=2a',
  linkLabel: 'Berakhot 2a',
  tags: 'timing, rashi',
});
J.save(gs, {
  id: 'g2',
  date: '2026-04-02',
  text: 'b',
  link: 'book.html?name=Tehillim&category=Tanach&ref=1',
  linkLabel: 'Tehillim 1',
  tags: 'timing',
});
J.save(gs, {
  id: 'g3',
  date: '2026-04-03',
  text: 'c',
  link: 'gemara.html?tractate=Shabbat&daf=3a',
  linkLabel: 'Shabbat 3a',
  tags: 'kashya',
});
J.save(gs, { id: 'g4', date: '2026-04-04', text: 'no link', tags: 'timing' });
const graph = J.mapGraph(J.load(gs));
ok(
  'map graph has one node per linked text with its own tags',
  graph.nodes.length === 3 &&
    graph.nodes.find((n) => n.label === 'Berakhot 2a').tags.join() === 'rashi,timing' &&
    graph.nodes.find((n) => n.label === 'Tehillim 1').tags.join() === 'timing'
);
ok(
  'map graph joins texts that share a tag, once',
  graph.edges.length === 1 &&
    graph.edges[0].tags.join() === 'timing' &&
    new Set([graph.edges[0].a, graph.edges[0].b]).size === 2
);
ok('map graph leaves unlinked entries out', graph.nodes.every((n) => n.label !== 'no link'));
const layout = J.mapLayout(graph, 720, 420);
ok(
  'map layout keeps every node inside the map',
  layout.nodes.length === 3 &&
    layout.nodes.every((n) => n.x >= 0 && n.x <= 720 && n.y >= 0 && n.y <= 420)
);
ok(
  'map layout edge endpoints sit on their nodes',
  layout.edges.length === 1 &&
    layout.edges.every((e) => {
      const a = layout.nodes.find((n) => n.url === e.a),
        b = layout.nodes.find((n) => n.url === e.b);
      return a && b && e.x1 === a.x && e.y1 === a.y && e.x2 === b.x && e.y2 === b.y;
    })
);
ok('map layout is deterministic', JSON.stringify(J.mapLayout(graph, 720, 420)) === JSON.stringify(layout));
ok('empty graph lays out empty', J.mapLayout({ nodes: [], edges: [] }).nodes.length === 0);
// At the real journal limit, all distinct links may share the same tag.
// The visual graph must stay bounded and not build the 499,500 all-pairs edges.
const big = Array.from({ length: J.MAX_ENTRIES }, (_, i) => ({
  id: 'large-' + i, date: '2026-04-01', text: 'synthetic', tags: ['shared'],
  link: 'book.html?name=Fixture&ref=' + String(i).padStart(4, '0'), linkLabel: 'Fixture ' + i,
}));
big[999].date = '2026-04-02';
big[998].link = big[997].link;
big[998].linkLabel = big[997].linkLabel;
const large = J.mapGraph(big);
const narrow = J.mapGraph(big, true);
ok('large map has at most ten texts and 18 edges but preserves complete count', large.totalNodes === 999 && large.nodes.length === 10 && large.edges.length === 18 && large.candidateEdges === 45 && J.textMap(big).length === 999);
ok('narrow map stays readable with six nodes and eight edges', narrow.nodes.length === 6 && narrow.edges.length === 8 && narrow.candidateEdges === 15 && narrow.totalNodes === 999);
ok('most-written text is selected first, then most recent and deterministic URL ties', large.nodes[0].url.endsWith('0997') && large.nodes[1].url.endsWith('0999') && large.nodes[2].url.endsWith('0000'));
ok('reordering input keeps the same selected nodes and connections', JSON.stringify(J.mapGraph(big.slice().reverse())) === JSON.stringify(large));
ok('every connected displayed node keeps at least one edge', large.nodes.every((n) => large.edges.some((e) => e.a === n.url || e.b === n.url)));
ok('wide and narrow graphs contain only real shared tags and no duplicate pairs', [large, narrow].every((g) => new Set(g.edges.map((e) => [e.a,e.b].sort().join('|'))).size === g.edges.length && g.edges.every((e) => e.tags.join() === 'shared')));
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
