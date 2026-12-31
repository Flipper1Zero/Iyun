// the reader's display layers in a real browser: alternate vocalized edition, independent punctuation parts, abbreviation help, credit line, mismatch shown as original, choices remembered; layer data comes from hand-made fixtures b/c a real edition may not be redistributed; run: node tests/browser/layers-ui-test.mjs
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { freePort } from '../../scripts/lib/free-port.mjs';
import { buildLayer } from '../../scripts/editorial/nikud-layer-build.mjs';
import { loadTractate } from '../../scripts/editorial/review-lib.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'layers-'));
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
let total = 0,
  failed = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' :: ' + d : ''));
};
const fixture = JSON.parse(
  fs.readFileSync(path.join(root, 'scripts', 'fixtures', 'nikud-sample.json'), 'utf8')
);
const layer = {
  tractate: 'Berakhot',
  kind: 'nikud',
  edition: {
    name: 'Fixture edition (test only)',
    license: 'test',
    attribution: 'Hand made for tests',
  },
  dafim: buildLayer(loadTractate('Berakhot').dapim, fixture).dafim,
};
// a deliberately wrong entry: letters differ, so the reader must keep the original word
layer.dafim['2a'].m1 = { ...layer.dafim['2a'].m1, v: 'שָׁלוֹם' };
const punct = JSON.parse(fs.readFileSync(path.join(root, 'punctuation', 'berachot.json'), 'utf8'));
const POINTED = { plain: ' אמר ', with: ' אָמַר ' };
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: 1300, height: 900 },
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const open = async (withLayers) => {
    await page.unroute('**/nikud/**').catch(() => {});
    await page.unroute('**/punctuation/**').catch(() => {});
    if (withLayers) {
      await page.route('**/nikud/index.json', (r) =>
        r.fulfill({ json: { tractates: ['berachot'] } })
      );
      await page.route('**/nikud/berachot.json', (r) => r.fulfill({ json: layer }));
      await page.route('**/punctuation/index.json', (r) =>
        r.fulfill({ json: { tractates: ['berachot'] } })
      );
      await page.route('**/punctuation/berachot.json', (r) => r.fulfill({ json: punct }));
    } else {
      await page.route('**/nikud/index.json', (r) => r.fulfill({ json: { tractates: [] } }));
    }
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
    await page.waitForSelector('#colMain .w');
    await page.waitForTimeout(300);
  };
  const word = (key) =>
    page.evaluate((k) => {
      const e = document.querySelector('#colMain .w[data-key="' + k + '"]');
      return e ? e.textContent.trim() : null;
    }, key);
  const setBox = async (id, v) => {
    await page.evaluate(
      ([i, val]) => {
        const c = document.getElementById(i);
        c.checked = val;
        c.dispatchEvent(new Event('change', { bubbles: true }));
      },
      [id, v]
    );
    await page.waitForTimeout(250);
  };
  const shown = (id) =>
    page.evaluate((i) => {
      const e = document.getElementById(i);
      return !!e && !e.hidden;
    }, id);
  await open(false);
  ok('no shipped vocalized edition: the switch stays hidden', !(await shown('nikudLayerRow')));
  // the printed Gemara has no nikud, so its switch is off and says why, where it used to turn on and change nothing
  const nikudSwitch = () => page.evaluate(() => ({
    off: document.getElementById('nikud').disabled,
    on: document.getElementById('nikud').checked,
    note: !document.getElementById('nikudNone').hidden,
    quick: !document.getElementById('qsVowels').hidden,
    points: [...document.querySelectorAll('#colMain .w')].filter((e) => /[\u05B0-\u05BC]/.test(e.textContent)).length,
  }));
  let sw = await nikudSwitch();
  ok('a daf without nikud: the switch is off, says why, and the quick button is gone', sw.off && !sw.on && sw.note && !sw.quick, JSON.stringify(sw));
  // a text that does have nikud: the word is one of the daf's own, given points only in this test
  await page.route('**/texts/daf/shabbat*.json', async (r) => {
    const res = await r.fetch();
    await r.fulfill({ response: res, body: (await res.text()).replaceAll(POINTED.plain, POINTED.with) });
  });
  await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=2b');
  await page.waitForFunction(() => window.IYUN_READER?.daf()?.dafEn === '2b' && document.querySelector('#colMain .w'));
  sw = await nikudSwitch();
  ok('a daf with nikud: the switch works and says nothing', !sw.off && !sw.note && sw.quick && sw.points === 0, JSON.stringify(sw));
  await setBox('nikud', true);
  sw = await nikudSwitch();
  ok('and turning it on shows the nikud', sw.on && sw.points > 0, JSON.stringify(sw));
  await setBox('nikud', false);
  await page.unroute('**/texts/daf/shabbat*.json');
  await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
  await page.waitForSelector('#colMain .w');
  const plain0 = await word('m0');
  await open(true);
  ok(
    'a shipped layer shows its switch, off by default',
    (await shown('nikudLayerRow')) &&
      !(await page.evaluate(() => document.getElementById('nikudLayer').checked))
  );
  ok('with the layer off the canonical word is drawn', (await word('m0')) === plain0);
  await setBox('nikudLayer', true);
  await page.waitForFunction(() =>
    /[ְ-ּ]/.test((document.querySelector('#colMain .w[data-key="m0"]') || {}).textContent || '')
  );
  ok('layer on: the word is drawn vocalized', /[ְ-ּ]/.test(await word('m0')));
  ok(
    'the word keeps its key (notes, dictionary, markup are keyed by it)',
    await page.evaluate(() => !!document.querySelector('#colMain .w[data-key="m0"]'))
  );
  ok(
    'a word whose vocalized form has other letters keeps the original',
    (await word('m1')) ===
      (await page.evaluate(() => {
        const d = window.IYUN_DAFS.find((x) => x.dafEn === '2a');
        const m = d.mishnah.trim().split(/\s+/).slice(1);
        return m[1];
      }))
  );
  ok(
    'the credit line names the edition',
    /Fixture edition/.test(await page.innerText('.layer-credit'))
  );
  ok('the mismatched layer reports why some words keep their original spelling',
    await shown('nikudSkipped') && /did not match/.test(await page.textContent('#nikudSkipped')));
  const canon = await page.evaluate(() =>
    window.IYUN_DAFS.find((x) => x.dafEn === '2a').gemara.slice(0, 40)
  );
  ok(
    'the canonical text in memory is unchanged by the layer',
    canon.length > 10 && !/[ְ-ּ]/.test(canon)
  );
  const marks0 = () =>
    page.evaluate(() => {
      const t = document.getElementById('colMain').textContent;
      return {
        commas: (t.match(/,/g) || []).length,
        ends: (t.match(/[.:?!]/g) || []).length,
        quotes: (t.match(/\u05F4/g) || []).length,
      };
    });
  const base = await marks0();
  await setBox('suggest', true);
  await page.waitForFunction(() => /״/.test(document.getElementById('colMain').textContent));
  ok('the parts switches appear with suggested punctuation', await shown('punctPartsRow'));
  const marks = () =>
    page.evaluate(() => {
      const t = document.getElementById('colMain').textContent;
      return {
        commas: (t.match(/,/g) || []).length,
        ends: (t.match(/[.:?!]/g) || []).length,
        quotes: (t.match(/״/g) || []).length,
      };
    });
  const all = await marks();
  ok(
    'all parts on: suggested commas, sentence ends and quotation marks are drawn',
    all.commas > base.commas && all.ends > base.ends && all.quotes > base.quotes,
    JSON.stringify(all)
  );
  await setBox('partCommas', false);
  const nc = await marks();
  ok(
    'commas off removes only commas',
    nc.commas === base.commas && nc.ends === all.ends && nc.quotes === all.quotes,
    JSON.stringify(nc)
  );
  await setBox('partCommas', true);
  await setBox('partEnds', false);
  const ne = await marks();
  ok(
    'sentence ends off removes only sentence ends',
    ne.ends === base.ends && ne.commas === all.commas && ne.quotes === all.quotes,
    JSON.stringify(ne)
  );
  await setBox('partEnds', true);
  await setBox('partQuotes', false);
  const nq = await marks();
  ok(
    'quotation marks off removes only quotation marks',
    nq.quotes === base.quotes && nq.commas === all.commas && nq.ends === all.ends,
    JSON.stringify(nq)
  );
  await setBox('partQuotes', true);
  ok('the vocalized edition and punctuation work together', /[ְ-ּ]/.test(await word('m0')));
  await setBox('suggest', false);
  ok(
    'punctuation off alone leaves the vocalized words',
    /[ְ-ּ]/.test(await word('m0')) && (await marks()).commas === base.commas
  );
  ok('the abbreviation list starts hidden', !await shown('abbrevPanel'));
  const previousText = await page.textContent('#colMain');
  await setBox('abbrevHelp', true);
  const report = await page.evaluate(() => {
    const titles = [...document.querySelectorAll('#colMain .w')].filter((w) => /Abbreviation:/.test(w.title));
    const rows = [...document.querySelectorAll('#abbrevList li')];
    return {
      matched: titles.length,
      allListed: titles.every((w) => rows.some((row) => row.textContent.includes(w.title.split('Abbreviation: ')[1]))),
      isolated: rows.every((row) => row.querySelectorAll('bdi[dir="rtl"]').length === 2),
    };
  });
  ok('every hover expansion is also listed in the settings with isolated Hebrew text',
    await shown('abbrevPanel') && report.matched > 0 && report.allListed && report.isolated &&
    previousText === await page.textContent('#colMain'), JSON.stringify(report));
  await setBox('abbrevHelp', false);
  ok('turning the help off removes its list and hover text',
    !await shown('abbrevPanel') && !await page.textContent('#abbrevList') &&
    !await page.locator('#colMain .w[title*="Abbreviation:"]').count());
  await setBox('abbrevHelp', true);
  await page.reload();
  await page.waitForSelector('#colMain .w');
  await page
    .waitForFunction(
      () =>
        /[ְ-ּ]/.test(
          (document.querySelector('#colMain .w[data-key="m0"]') || {}).textContent || ''
        ),
      null,
      { timeout: 8000 }
    )
    .catch(() => {});
  ok(
    'the choices are remembered on this device',
    /[ְ-ּ]/.test(await word('m0')) &&
      (await page.evaluate(() => document.getElementById('abbrevHelp').checked))
  );
  await setBox('nikudLayer', false);
  ok('turning the layer off restores the canonical word', (await word('m0')) === plain0);
  ok('no script errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
