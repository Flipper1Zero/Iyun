// the reader's notes and argument maps as W3C Web Annotations (https://www.w3.org/TR/annotation-model/), so another annotation tool can read them, nothing leaves the browser: the notes page offers the result as a download
(function (root) {
  'use strict';
  // a note can quote words of the gemara, which carry this credit, the same for every tractate (texts/daf, sources.gemara)
  var GEMARA = 'Vilna Talmud, digitized on Hebrew Wikisource, via the open Sefaria-Export dataset',
    GEMARA_RIGHTS = 'Vilna Talmud (public domain); digitization CC-BY-SA';
  function iso(at) {
    var d = new Date(at);
    return at && Number.isFinite(d.getTime()) ? d.toISOString() : '';
  }
  // notes: { key, label, title, text, href, kind, quote, created, updated, folder, tags }, maps: { ref, title, href, outline }
  // base is the address of the site, an annotation has to name the page it is about by its full address
  function page(notes, maps, base, now) {
    var at = function (path) {
      return new URL(path, base).href;
    };
    function item(key, motivation, bodies, target) {
      return {
        id: at('notes.html') + '#' + encodeURIComponent(key),
        type: 'Annotation',
        motivation: motivation,
        body: bodies,
        target: target,
      };
    }
    function text(value, purpose) {
      var b = { type: 'TextualBody', value: value, format: 'text/plain' };
      if (purpose) b.purpose = purpose;
      return b;
    }
    var items = notes.map(function (n) {
      var labels = (n.folder ? [n.folder] : []).concat(n.tags || []).filter(function (t, i, all) {
        return t && all.indexOf(t) === i;
      });
      var source = { id: at(n.href), type: 'Text', format: 'text/html', 'dc:title': n.title || n.label },
        target = source;
      if (n.quote) {
        source['dc:source'] = GEMARA;
        source['dc:rights'] = GEMARA_RIGHTS;
        target = { type: 'SpecificResource', source: source, selector: { type: 'TextQuoteSelector', exact: n.quote } };
      }
      var a = item(
        n.key,
        'commenting',
        [text(n.text, 'commenting')].concat(
          labels.map(function (t) {
            return text(t, 'tagging');
          })
        ),
        target
      );
      if (iso(n.created)) a.created = iso(n.created);
      if (iso(n.updated)) a.modified = iso(n.updated);
      return a;
    });
    maps.forEach(function (m) {
      items.push(
        item('map:' + m.ref, 'describing', [text(m.outline, 'describing')], { id: at(m.href), type: 'Text', format: 'text/html', 'dc:title': m.title })
      );
    });
    return {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      id: at('notes.html') + '#export-' + now,
      type: 'AnnotationPage',
      items: items,
    };
  }
  var api = { page: page, GEMARA: GEMARA, GEMARA_RIGHTS: GEMARA_RIGHTS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_OPEN_EXPORT = api;
})(typeof window !== 'undefined' ? window : globalThis);
