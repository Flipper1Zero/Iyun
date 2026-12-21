// the "אמר מר" cue says "The Master said" only when no name follows, "אמר מר עוקבא" is Mar Ukva speaking (IY-T028), run: node tests/unit/argument-cues-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx = { window: {} };
ctx.globalThis = ctx;
vm.runInNewContext(fs.readFileSync(new URL('../../src/js/argument-cues.js', import.meta.url), 'utf8'), ctx);
const C = ctx.window.IYUN_ARGUMENT_CUES;
const toks = (s) => s.split(' ').map((h, i) => ({ h, key: 'g' + i }));
const labels = (s) => Object.values(C.hebrewMarkers(toks(s))).map((f) => f.meaning);
assert.deepEqual(labels('אמר מר כדי להרחיק'), ['The Master said', 'The Master said']);
for (const s of ['אמר מר עוקבא כל', 'אמר מר זוטרא הכי', 'אמר מר בריה דרבינא']) assert.deepEqual(labels(s), [], s);
// the other formulas are untouched
assert.deepEqual(labels('תנו רבנן'), ['The Sages taught', 'The Sages taught']);
console.log('argument cues test ok');
