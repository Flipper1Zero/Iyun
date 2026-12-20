// a Mishnah link for a tractate whose names-list key differs ("Mishnah Brachot") must open the Mishnah, not the Bavli of the same name (IY-T033)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../../src/js/library.js', import.meta.url), 'utf8');
const data = {
  'texts/names.json': {
    names: {
      'Mishnah Brachot': { title: 'Mishnah Berakhot', ref: 'Mishnah Berakhot' },
      Brachot: { title: 'Berakhot', ref: 'Berakhot' },
      'Mishnah Shabbat': { title: 'Mishnah Shabbat', ref: 'Mishnah Shabbat' },
      Shabbat: { title: 'Shabbat', ref: 'Shabbat' },
    },
    books: { 'Mishnah Berakhot': 'mb', Berakhot: 'b', 'Mishnah Shabbat': 'ms', Shabbat: 's' },
    commentaries: {},
  },
};
const window = {};
const fetch = async (u) => ({ ok: u in data, status: u in data ? 200 : 404, json: async () => data[u] });
vm.runInNewContext(source, { window, fetch });
const lib = window.IYUN_LIB;
const t = async (c, n) => (await lib.resolve(c, n))?.title;
assert.equal(await t('Mishnah', 'Berakhot'), 'Mishnah Berakhot', 'Mishnah Berakhot opened the Bavli');
assert.equal(await t('Talmud', 'Berakhot'), 'Berakhot');
assert.equal(await t('Mishnah', 'Brachot'), 'Mishnah Berakhot');
assert.equal(await t('Talmud', 'Brachot'), 'Berakhot');
assert.equal(await t('Mishnah', 'Shabbat'), 'Mishnah Shabbat');
assert.equal(await t('Talmud', 'Shabbat'), 'Shabbat');
assert.equal(await t('Tanach', 'Berakhot'), 'Berakhot', 'other categories keep the bare name');
console.log('library resolve ok');
