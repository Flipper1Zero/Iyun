// keep discovery separate from release decisions, this reader has no network or approval path
import { readFileSync } from 'node:fs';

export function identity(link) {
  const url = new URL(link);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
    throw Error('Expected a public web address');
  const repo = /^\/([\w.-]+)\/([\w.-]+)(?:\/(.*))?$/.exec(url.pathname);
  if (url.host !== 'github.com' || !repo) return { url: url.href, commit: null };
  const [, owner, name, tail = ''] = repo;
  const pin = /^(?:commit|blob|tree)\/([a-f0-9]{40})(?:\/|$)/i.exec(tail);
  return {
    url: ('https://github.com/' + owner + '/' + name.replace(/\.git$/i, '')).toLowerCase(),
    commit: pin ? pin[1].toLowerCase() : null,
  };
}

function held(source) {
  return {
    ...source,
    occurrences: [],
    code: { spdx: null, licenseText: null },
    terms: {
      assets: null, rawText: null, derivedText: null, translations: null,
      audio: null, transcripts: null, modelWeights: null,
    },
    dependencies: null,
    maintainerActivity: null,
    rightsHolder: null,
    permission: null,
    approvalHistory: [],
    tests: [],
    status: 'hold',
    reason: 'Historical lead only. No independent rights, dependency or safety review.',
  };
}

export function inventory(markdown, expected = 1534) {
  const entries = new Map();
  const expanded = new Map();
  const original = new Set();
  let appendix = '', group = '', section = '';
  for (const [index, line] of markdown.split(/\r?\n/).entries()) {
    const header = /^# Appendix ([AB])\b/.exec(line);
    if (header) appendix = header[1];
    if (/^#{2,3} /.test(line)) section = line.replace(/^#+ /, '');
    const bucket = /^## (.+) \((\d+)\)$/.exec(line);
    if (appendix === 'A' && bucket) group = bucket[1];
    const row = appendix === 'A' ? /^- \[/.exec(line) : /^(\d+)\. \*\*([DMPSE])\*\* \[/.exec(line);
    if (appendix && !row) continue;
    const links = [...line.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)];
    if (appendix && !links.length) throw Error('Missing link on line ' + (index + 1));
    for (const [, link] of appendix ? links.slice(0, 1) : links) {
      const source = identity(link);
      const key = JSON.stringify([source.url, source.commit]);
      if (!entries.has(key)) entries.set(key, held(source));
      const record = entries.get(key);
      const occurrence = { line: index + 1, section, link };
      if (appendix === 'A') {
        if (!group || expanded.has(key)) throw Error('Invalid expanded row on line ' + (index + 1));
        expanded.set(key, group);
        record.screen = group;
        if (group === 'Fork') record.reason = 'Check upstream terms and unique changes.';
        if (group === 'Empty repository') record.reason = 'No implementation established.';
      } else if (appendix === 'B') {
        if (!expanded.has(key) || original.has(key) || Number(row[1]) !== original.size + 1)
          throw Error('Discovery mismatch on line ' + (index + 1));
        original.add(key);
        occurrence.order = Number(row[1]);
        occurrence.signal = row[2];
      }
      record.occurrences.push(occurrence);
    }
  }
  if (expanded.size !== expected || original.size !== expected)
    throw Error('Incomplete inventories. Expected ' + expected + ' rows in each.');
  return {
    schema: 1,
    inventorySize: expanded.size,
    screens: Object.fromEntries(
      Array.from(Map.groupBy(expanded.values(), (name) => name), ([name, rows]) => [name, rows.length])
    ),
    entries: [...entries.values()],
  };
}

if (import.meta.main) {
  if (process.argv.length !== 3) throw Error('Supply one local research report path.');
  const result = inventory(readFileSync(process.argv[2], 'utf8'));
  console.log(JSON.stringify(result));
}
