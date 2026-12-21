// Ein Mishpat Ner Mitzvah for the amud being read: the lettered reference markers that sit in the Gemara text and the notes they point to, for the traditional layout. The data is margins/ein-mishpat/<tractate>.json, imported from Hebrew Wikisource (CC BY-SA) by scripts/build/import-wikisource-margins.mjs, which keeps a marker only where the word after it matches Iyun's own text exactly. The Gemara words and their keys are never touched, a tractate or amud without data answers null and the layout draws nothing.
(function () {
  'use strict';
  var files = {};
  function slug(name) {
    return String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }
  function file(name) {
    var s = slug(name === 'Berachot' ? 'Berakhot' : name);
    if (!s) return Promise.resolve(null);
    if (!files[s])
      files[s] = fetch('margins/ein-mishpat/' + s + '.json')
        .then(function (r) {
          return r.ok ? r.json() : null;
        })
        .catch(function () {
          delete files[s];
          return null;
        });
    return files[s];
  }
  // -> Promise<{refs:[{m,k}], notes:{m:text}} | null>
  function load(tractate, amud) {
    if (!/^\d{1,3}[ab]$/.test(amud || '')) return Promise.resolve(null);
    return file(tractate).then(function (f) {
      var d = f && f.dapim && f.dapim[amud];
      return d && Array.isArray(d.refs) && d.refs.length ? d : null;
    });
  }
  window.IYUN_EIN_MISHPAT = { load: load };
})();
