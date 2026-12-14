// makes the jsonl for scripts/build/build-lexicon.mjs from sefaria's public database dump (the jastrow dictionary entries in it) run: node scripts/build/fetch-jastrow.mjs [--out entries.jsonl] [--bson lexicon_entry.bson]
//       node scripts/build/build-lexicon.mjs entries.jsonl
// it downloads the ~2.7 gb dump stream (nothing is saved except the one collection it needs) unless --bson points at a copy the license is read from sefaria's own record of the jastrow version, if that record has none the script stops, nothing is assumed no dependencies: a small gunzip + tar reader + bson reader live below
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const DUMP = 'https://storage.googleapis.com/sefaria-mongo-backup/dump_small.tar.gz';
const WANT = 'dump/sefaria/lexicon_entry.bson';
const VERSIONS = 'https://www.sefaria.org/api/texts/versions/Jastrow';
const LEXICON = 'Jastrow Dictionary';

// minimal bson reader, only the types that show up in these collections, anything else throws so it can't misread quietly
export function decodeBson(buf, start = 0) {
  const len = buf.readInt32LE(start);
  return { doc: readDoc(buf, start, false), next: start + len };
}
function readCString(buf, pos) {
  const end = buf.indexOf(0, pos);
  return [buf.toString('utf8', pos, end), end + 1];
}
function readDoc(buf, start, asArray) {
  const len = buf.readInt32LE(start),
    out = asArray ? [] : {};
  let pos = start + 4;
  while (pos < start + len - 1) {
    const type = buf[pos++];
    let key;
    [key, pos] = readCString(buf, pos);
    let v;
    switch (type) {
      case 0x01:
        v = buf.readDoubleLE(pos);
        pos += 8;
        break;
      case 0x02: {
        const n = buf.readInt32LE(pos);
        v = buf.toString('utf8', pos + 4, pos + 4 + n - 1);
        pos += 4 + n;
        break;
      }
      case 0x03:
      case 0x04:
        v = readDoc(buf, pos, type === 0x04);
        pos += buf.readInt32LE(pos);
        break;
      case 0x05: {
        const n = buf.readInt32LE(pos);
        v = buf.subarray(pos + 5, pos + 5 + n);
        pos += 5 + n;
        break;
      }
      case 0x07:
        v = buf.toString('hex', pos, pos + 12);
        pos += 12;
        break;
      case 0x08:
        v = buf[pos++] === 1;
        break;
      case 0x09:
        v = Number(buf.readBigInt64LE(pos));
        pos += 8;
        break;
      case 0x0a:
        v = null;
        break;
      case 0x10:
        v = buf.readInt32LE(pos);
        pos += 4;
        break;
      case 0x12:
        v = Number(buf.readBigInt64LE(pos));
        pos += 8;
        break;
      default:
        throw new Error('Unsupported BSON type 0x' + type.toString(16) + ' at key ' + key);
    }
    if (asArray) out.push(v);
    else out[key] = v;
  }
  return out;
}

// a jastrow entry is: morphology + senses[], a sense has a definition, an optional number and grammar, and may hold more senses this flattens it to plain-ish text (the builder strips the html tags)
export function definitionText(content) {
  const lines = [];
  if (content && content.morphology) lines.push(String(content.morphology));
  (function walk(senses, depth) {
    for (const s of senses || []) {
      const head = [
        s.number ? String(s.number) : '',
        s.grammar ? '(' + JSON.stringify(s.grammar) + ')' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const own = [head, s.definition || ''].filter(Boolean).join(' ').trim();
      if (own) lines.push('  '.repeat(depth) + own);
      if (Array.isArray(s.senses)) walk(s.senses, depth + 1);
    }
  })(content && content.senses, 0);
  return lines.join('\n');
}

// every jastrow entry in the bson as { headword, definition } (alternative headwords get their own line so a tapped word finds them)
export function entriesFromBson(buf, lexiconName = LEXICON) {
  const out = [],
    alts = []; // alternative spellings go after every main headword so a main entry is always listed first
  let pos = 0;
  while (pos < buf.length) {
    const { doc, next } = decodeBson(buf, pos);
    pos = next;
    if (doc.parent_lexicon !== lexiconName) continue;
    const definition = definitionText(doc.content);
    // a bare grammar label ("m.") with no sense text is not a definition, skip it rather than show an empty card
    const hasSense = JSON.stringify((doc.content && doc.content.senses) || []).includes(
      '"definition":"'
    );
    if (!doc.headword || !definition.trim() || !hasSense) continue;
    out.push({ headword: doc.headword, definition });
    for (const alt of doc.alt_headwords || [])
      if (alt && alt !== doc.headword) alts.push({ headword: alt, definition });
  }
  return out.concat(alts);
}

// pulls one file out of a gzipped tar stream without saving the rest
export async function extractFromTarGz(stream, wanted) {
  let carry = Buffer.alloc(0),
    skip = 0,
    pad = 0,
    cur = null;
  const chunks = [];
  for await (const chunk of stream.pipe(zlib.createGunzip())) {
    let buf = carry.length ? Buffer.concat([carry, chunk]) : chunk;
    carry = Buffer.alloc(0);
    for (;;) {
      if (cur) {
        const take = Math.min(cur.left, buf.length);
        if (cur.keep) chunks.push(buf.subarray(0, take));
        cur.left -= take;
        buf = buf.subarray(take);
        if (cur.left > 0) break;
        pad = cur.pad;
        const done = cur.keep;
        cur = null;
        if (done) return Buffer.concat(chunks);
      }
      if (pad) {
        const t = Math.min(pad, buf.length);
        pad -= t;
        buf = buf.subarray(t);
        if (pad) break;
      }
      if (buf.length < 512) {
        carry = buf;
        break;
      }
      const h = buf.subarray(0, 512);
      buf = buf.subarray(512);
      if (h.every((b) => b === 0)) continue;
      const name = h.toString('utf8', 0, 100).replace(/\0.*$/, ''),
        size = parseInt(h.toString('ascii', 124, 136).replace(/\0.*$/, '').trim() || '0', 8),
        prefix = h.toString('utf8', 345, 500).replace(/\0.*$/, '');
      const full = (prefix ? prefix + '/' : '') + name;
      cur = {
        left: size,
        pad: (512 - (size % 512)) % 512,
        keep: full.replace(/^\.\//, '') === wanted,
      };
      void skip;
    }
  }
  throw new Error(wanted + ' was not found in the dump.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2),
    arg = (n) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : null);
  const out = path.resolve(arg('--out') || 'jastrow-entries.jsonl');
  // 1) the license, from sefaria's record of this version, nothing is assumed
  const vr = await fetch(VERSIONS);
  if (!vr.ok) throw new Error('Could not read the Jastrow version record (' + vr.status + ').');
  const versions = await vr.json();
  const v = (Array.isArray(versions) ? versions : []).find(
    (x) => x.title === 'Jastrow' && x.license
  );
  if (!v) {
    console.error("Sefaria's record for Jastrow has no license, so nothing was built.");
    process.exit(1);
  }
  const license = v.license + (v.digitizedBySefaria ? ' (digitized by Sefaria)' : '');
  const lexicon = 'Jastrow Dictionary, ' + (v.versionTitle || 'Luzac 1903') + ', via Sefaria';
  console.log('License per Sefaria: ' + license);
  // 2) the entries
  let buf;
  if (arg('--bson')) buf = fs.readFileSync(arg('--bson'));
  else {
    console.log('Downloading the Sefaria dump stream (about 2.7 GB, only one collection is kept)…');
    const { Readable } = await import('node:stream');
    const r = await fetch(DUMP);
    if (!r.ok) throw new Error('Dump download failed (' + r.status + ').');
    buf = await extractFromTarGz(Readable.fromWeb(r.body), WANT);
  }
  const entries = entriesFromBson(buf);
  if (!entries.length) {
    console.error('No Jastrow entries found, nothing written.');
    process.exit(1);
  }
  fs.writeFileSync(
    out,
    entries.map((e) => JSON.stringify({ ...e, lexicon, license })).join('\n') + '\n'
  );
  console.log('Wrote ' + entries.length + ' entries to ' + out);
  console.log('Next: node scripts/build/build-lexicon.mjs ' + out);
}
