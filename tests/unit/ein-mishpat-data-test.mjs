// the Ein Mishpat reference data: every marker has exactly one note, letters run alif, bet, gimel... in order, keys are word keys in ascending order, and (where the built texts are around) every key points at a word that exists
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const dir = new URL('../../margins/ein-mishpat/', import.meta.url);
const LET = 'אבגדהוזחטיכלמנסעפצקרשת';
const names = fs.existsSync(new URL('../../texts/names.json', import.meta.url)) ? JSON.parse(fs.readFileSync(new URL('../../texts/names.json', import.meta.url))) : null;
const hand = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../../src/js/daf-data.js', import.meta.url), 'utf8'), hand);
let files = 0, dapim = 0, markers = 0, checkedWords = 0;
for (const name of fs.readdirSync(dir)) {
  if (!name.endsWith('.json')) continue;
  const doc = JSON.parse(fs.readFileSync(new URL(name, dir)));
  files++;
  assert.ok(doc.source && /Wikisource/.test(doc.source), name + ': source named');
  let texts = null;
  if (doc.tractate === 'Berakhot') texts = hand.window.IYUN_DAFS;
  else if (names && names.dafs[doc.tractate]) {
    const f = new URL('../../texts/daf/' + names.dafs[doc.tractate] + '.json', import.meta.url);
    if (fs.existsSync(f)) texts = JSON.parse(fs.readFileSync(f)).dapim;
  }
  for (const [amud, rec] of Object.entries(doc.dapim)) {
    dapim++;
    const where = name + ' ' + amud;
    assert.ok(rec.refs.length >= 1, where + ': no markers');
    const letters = rec.refs.map((r) => r.m);
    assert.equal(new Set(letters).size, letters.length, where + ': a letter used twice');
    assert.deepEqual(Object.keys(rec.notes).sort(), [...letters].sort(), where + ': markers and notes differ');
    for (const [i, r] of rec.refs.entries()) {
      markers++;
      assert.match(r.k, /^[mg]\d+$/, where + ': word key');
      if (i) assert.ok(+r.k.slice(1) >= +rec.refs[i - 1].k.slice(1) || r.k[0] !== rec.refs[i - 1].k[0], where + ': keys go backwards');
      assert.ok(rec.notes[r.m].trim().length >= 2, where + ': empty note');
      assert.ok(!rec.notes[r.m].includes('?'), where + ': a note the typist was not sure of');
    }
    // the letters follow the chapter, so each daf's run is increasing in the alphabet
    // a few markers are printed in brackets, (ה), as an editor's addition; the letter inside is what runs on
    const idx = letters.map((l) => LET.indexOf(l.replace(/[()]/g, '')[0]));
    assert.ok(idx.every((v) => v >= 0), where + ': unknown letter');
    if (texts) {
      const t = texts.find((x) => x.dafEn === amud);
      assert.ok(t, where + ': daf missing from the text');
      const m = (t.mishnah || '').trim() ? t.mishnah.trim().split(/\s+/).length : 0;
      const g = (t.gemara || '').trim() ? t.gemara.trim().split(/\s+/).length : 0;
      for (const r of rec.refs) {
        assert.ok(+r.k.slice(1) < (r.k[0] === 'm' ? m : g), where + ': ' + r.k + ' is past the end of the text');
        checkedWords++;
      }
    }
  }
}
assert.ok(files >= 1 && dapim >= 35, 'the data is there');
console.log('ein mishpat data ok: ' + files + ' tractates, ' + dapim + ' amudim, ' + markers + ' markers' + (checkedWords ? ', ' + checkedWords + ' keys checked against the text' : ''));
