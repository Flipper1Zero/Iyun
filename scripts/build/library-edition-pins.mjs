// Exact candidate editions screened in CI 1324 / artifact 18175938642.
// Only new expansion titles are pinned; existing editions and refs are untouched.
import { createHash } from 'node:crypto';
export const HEBREW_PINS = Object.freeze({
  "Likkutei Torah": {
    "versionTitle": "Kehot Publication Society",
    "license": "CC-BY-NC",
    "versionSource": "http://kehot.com",
    "url": "https://storage.googleapis.com/sefaria-export/json/Chasidut/Chabad/Likkutei%20Torah/Hebrew/Kehot%20Publication%20Society.json"
  },
  "Torah Ohr": {
    "versionTitle": "Kehot Publication Society",
    "license": "CC-BY-NC",
    "versionSource": "http://kehot.com",
    "url": "https://storage.googleapis.com/sefaria-export/json/Chasidut/Chabad/Torah%20Ohr/Hebrew/Kehot%20Publication%20Society.json"
  },
  "Sefer HaMiddot": {
    "versionTitle": "Sefer HaMidot, Moghilev, 1811",
    "license": "Public Domain",
    "versionSource": "https://www.nli.org.il/he/books/NNL_ALEPH002016939",
    "url": "https://storage.googleapis.com/sefaria-export/json/Chasidut/Breslov/Sefer%20HaMiddot/Hebrew/Sefer%20HaMidot%2C%20Moghilev%2C%201811.json"
  },
  "Likutei Halakhot": {
    "versionTitle": "Likutey Halakhot, Breslov Research Institute. Jerusalem-New York, 2019",
    "license": "CC-BY-NC",
    "versionSource": "https://www.nli.org.il/he/books/NNL_ALEPH997008193283205171/NLI",
    "url": "https://storage.googleapis.com/sefaria-export/json/Chasidut/Breslov/Likutei%20Halakhot/Hebrew/Likutey%20Halakhot%2C%20Breslov%20Research%20Institute.%20Jerusalem-New%20York%2C%202019.json"
  },
  "Guide for the Perplexed": {
    "versionTitle": "Moreh Nevuchim, translated by Ibn Tibon",
    "license": "Public Domain",
    "versionSource": "http://mobile.tora.ws/",
    "url": "https://storage.googleapis.com/sefaria-export/json/Jewish%20Thought/Rishonim/Guide%20for%20the%20Perplexed/Hebrew/Moreh%20Nevuchim%2C%20translated%20by%20Ibn%20Tibon.json"
  },
  "Akeidat Yitzchak": {
    "versionTitle": "Akeidat Yitzchak, Pressburg 1849",
    "license": "Public Domain",
    "versionSource": "https://www.nli.org.il/he/books/NNL_ALEPH002034858",
    "url": "https://storage.googleapis.com/sefaria-export/json/Jewish%20Thought/Rishonim/Akeidat%20Yitzchak/Hebrew/Akeidat%20Yitzchak%2C%20Pressburg%201849.json"
  },
  "Sefer HaIkkarim": {
    "versionTitle": "Sefer Ha-'ikkarim",
    "license": "CC-BY",
    "versionSource": "https://www.nli.org.il/he/books/NNL_ALEPH001187491",
    "url": "https://storage.googleapis.com/sefaria-export/json/Jewish%20Thought/Rishonim/Sefer%20HaIkkarim/Hebrew/Sefer%20Ha-%27ikkarim.json"
  }
});
export function choosePinnedHebrew(title, entries) {
  if (!Object.hasOwn(HEBREW_PINS,title)) return null;
  const pin=HEBREW_PINS[title];
  const matches=entries.filter(e=>e.versionTitle===pin.versionTitle && e.json_url===pin.url);
  if (matches.length!==1) throw new Error('Pinned Hebrew edition missing or ambiguous: '+title);
  return matches[0];
}
export function validatePinnedHebrew(title, source) {
  const pin=HEBREW_PINS[title];
  if (!pin || !source || source.title!==title || source.versionTitle!==pin.versionTitle ||
      source.language!=='he' || source.actualLanguage!=='he' ||
      String(source.license??'').trim()!==pin.license ||
      String(source.versionSource??'').trim()!==pin.versionSource) {
    throw new Error('Pinned Hebrew edition metadata changed: '+title);
  }
  if (!source.text || typeof source.text!=='object') throw new Error('Pinned Hebrew edition missing text: '+title);
  return {
    title:pin.versionTitle,license:pin.license,source:pin.versionSource,
    sourceTextSha256:createHash('sha256').update(JSON.stringify(source.text)).digest('hex'),
  };
}
