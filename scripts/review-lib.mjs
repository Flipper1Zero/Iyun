// shared bits for the review scripts (ai-check, signoff, revoke, index), the ledger is an append-only list of review events kept next to the annotations, nothing in here ever turns a draft into reviewed by itself, only review-signoff.mjs does that and only for a named person
import clientPaths from '../scripts/client-paths.cjs';
const { clientPath } = clientPaths;
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
// tests point this at a temp copy so they never touch the real annotations
export const annDir = process.env.IYUN_ANNOTATIONS_DIR || path.join(root, 'annotations');
export const ledgerFile = path.join(annDir, 'review-ledger.json');

export function loadApi() {
  const api = {};
  vm.runInNewContext(fs.readFileSync(clientPath(root, 'annotation-data.js'), 'utf8'), api);
  return api;
}

// the hebrew text of a tractate and the annotation file name for it (berakhot is hand built, the rest is generated)
export function loadTractate(tractate) {
  if (tractate === 'Berakhot') {
    const handBuilt = { window: {} };
    vm.runInNewContext(fs.readFileSync(clientPath(root, 'daf-data.js'), 'utf8'), handBuilt);
    return { slug: 'berakhot', dapim: handBuilt.window.IYUN_DAFS, edition: 'Berakhot (daf-data.js): Vilna Talmud, Hebrew Wikisource, via Sefaria export' };
  }
  const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8'));
  const slug = names.dafs && names.dafs[tractate];
  if (!slug) throw Error('Unknown tractate: ' + tractate);
  const file = path.join(root, 'texts/daf', slug + '.json');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  // the review is bound to this edition string b/c a changed source text makes the old review stale
  return { slug, dapim: doc.dapim, edition: String((doc.sources && doc.sources.gemara) || '') };
}

export function readAnnotations(slug) {
  const file = path.join(annDir, slug + '.json');
  return { file, data: JSON.parse(fs.readFileSync(file, 'utf8')) };
}

export function writeJson(file, data) {
  fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(file + '.tmp', file);
}

export function readLedger() {
  if (!fs.existsSync(ledgerFile)) return { schema: 1, events: [] };
  return JSON.parse(fs.readFileSync(ledgerFile, 'utf8'));
}

// kinds: ai-check, human-issues, human-signoff, revoked
export function appendEvent(event) {
  const ledger = readLedger();
  ledger.events.push({ ...event, at: event.at || new Date().toISOString() });
  writeJson(ledgerFile, ledger);
}

// the latest ai-check for a daf that still applies to the annotation as it is now (same version and text hash), a newer edit makes an older check stale on purpose, so it has to be redone
export function currentAiCheck(ledger, tractate, daf, version, textHash) {
  const list = ledger.events.filter(
    (e) =>
      e.tractate === tractate &&
      e.daf === daf &&
      (e.kind === 'ai-check' || e.kind === 'revoked' || e.kind === 'human-signoff')
  );
  const last = list[list.length - 1];
  if (!last || last.kind !== 'ai-check') return null;
  return last.annotationVersion === version && last.textHash === textHash ? last : null;
}
