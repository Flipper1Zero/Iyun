// joins the two research inventories with the decisions into one registry, no network and no approval path, a decision here never clears a license
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DECISIONS = ['adopt', 'adapt', 'independently-implement', 'benchmark', 'reference-only', 'permission-required', 'defer', 'reject', 'already-implemented', 'unable-to-verify'];

const ENGINES = ['ai', 'alignment', 'audio', 'collaboration', 'digitization', 'knowledge', 'language', 'learning', 'library', 'reader', 'review', 'sugya'];
// quoted fields may hold commas, quotes and line breaks, a damaged file stops the build b/c a lost row would look like a candidate nobody listed
export function parseCsv(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = [[]];
  let field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') {
      rows.at(-1).push(field);
      field = '';
      if (c === '\n') rows.push([]);
    } else if (c !== '\r') field += c;
  }
  if (quoted) throw Error('A quoted field is never closed');
  if (field || rows.at(-1).length) rows.at(-1).push(field);
  const [head, ...body] = rows.filter((r) => r.length);
  const odd = body.findIndex((r) => r.length !== head.length);
  if (odd >= 0) throw Error('Row ' + (odd + 2) + ' has ' + body[odd].length + ' fields, not ' + head.length);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

// github names ignore case and www. is the same site, so an address in both inventories is one candidate
export const key = (url) => url.toLowerCase().replace(/^(https?:\/\/)www\./, '$1').replace(/\/+$/, '');

export function buildRegistry(github, named, decisions) {
  const byUrl = new Map();
  for (const g of github)
    byUrl.set(key(g.url), {
      name: g.repository, url: g.url, screening: g.screening_status.replace(/ \(\d+\)$/, ''), license: g.license_signal,
      sizeKb: Number(g.size_kb), stars: Number(g.stars) || 0, lastActivity: g.last_activity_signal || null, purpose: g.description || null,
    });
  for (const n of named) {
    const k = key(n.url);
    if (!byUrl.has(k)) byUrl.set(k, { name: n.resource, url: n.url, license: null, purpose: null });
    (byUrl.get(k).passes ??= []).push({ section: n.section, line: Number(n.source_line), capability: n.capability, licenseOrRisk: n.license_or_risk });
  }
  const chosen = new Map();
  for (const d of decisions) {
    if (chosen.has(key(d.url))) throw Error('Two decisions for ' + d.url);
    if (!byUrl.has(key(d.url))) throw Error('Decision for an unknown candidate ' + d.url);
    if (!DECISIONS.includes(d.decision)) throw Error('Unknown decision ' + d.decision);
    if (d.engine && !ENGINES.includes(d.engine)) throw Error('Unknown engine ' + d.engine);
    if (d.capabilities && !d.capabilities.split(',').every((c) => /^\d+$/.test(c) && c >= 1 && c <= 87)) throw Error('Unknown capability for ' + d.url);
    if (!d.reason) throw Error('No reason for ' + d.url);
    chosen.set(key(d.url), d);
  }
  const entries = [];
  for (const [k, e] of [...byUrl].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const d = chosen.get(k);
    // an empty repository needs no judgment
    if (!d && e.screening !== 'Empty repository') throw Error('No decision for ' + e.url);
    entries.push({
      ...e,
      decision: d ? d.decision : 'reject',
      reason: d ? d.reason : 'The repository was empty when it was listed.',
      capabilities: d?.capabilities ? d.capabilities.split(',').map(Number) : [],
      engine: d?.engine || null,
    });
  }
  return entries;
}

export function load(root) {
  const read = (f) => parseCsv(fs.readFileSync(path.join(root, 'docs/library-expansion', f), 'utf8'));
  return buildRegistry(read('GITHUB-RESEARCH-INVENTORY.csv'), read('RESEARCH-RESOURCE-REGISTER.csv'), read('RESEARCH-DECISIONS.csv'));
}

// one candidate per line keeps a changed decision readable in a diff
export function render(entries) {
  const counts = {};
  for (const e of entries) counts[e.decision] = (counts[e.decision] || 0) + 1;
  const head = {
    snapshot: '2026-12-28',
    basis: 'Decided from the recorded names, descriptions and license notes. No repository was opened, so code, dependencies, security, asset rights and current licenses are not checked. Read them at an exact commit before any use.',
    decidedBy: 'machine, not reviewed by a person',
    total: entries.length,
    counts,
  };
  return JSON.stringify(head, null, 2).slice(0, -2) + ',\n  "candidates": [\n' + entries.map((e) => '    ' + JSON.stringify(e)).join(',\n') + '\n  ]\n}\n';
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const file = path.join(root, 'docs/implementation/RESEARCH-REGISTRY.json');
  const text = render(load(root));
  if (process.argv.includes('--write')) fs.writeFileSync(file, text);
  else if (fs.readFileSync(file, 'utf8') !== text) {
    console.error('RESEARCH-REGISTRY.json is out of date, run node scripts/research/build-registry.mjs --write');
    process.exit(1);
  }
  console.log(JSON.stringify(JSON.parse(text).counts));
}
