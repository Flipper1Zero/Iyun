// res-01: related sources from typed links ('mareh mekomos', parallels, quotations, mesoras hashas), pure, no dom, no network, umd for the builder script, the tests and the reader, a link is a pointer between two places, it never carries text, types are shown by label, an unknown type is shown as 'related (type not stated)' and never invented into a known one
(function (root) {
  'use strict';
  var TYPES = {
    commentary: 'Commentary',
    quotation: 'Quotation',
    quotation_auto_tanakh: 'Quotation',
    reference: 'Reference',
    related: 'Related',
    targum: 'Targum',
    'mishnah in talmud': 'Mishnah in Talmud',
    'mesorat hashas': 'Mesoras HaShas',
    'ein mishpat / ner mitzvah': 'Ein Mishpat / Ner Mitzvah',
    midrash: 'Midrash',
    summary: 'Summary',
    allusion: 'Allusion',
    'liturgical link': 'Liturgy',
    'sifrei mitzvot': 'Sefer HaMitzvot',
  };
  var ORDER = [
    'Mesoras HaShas',
    'Mishnah in Talmud',
    'Quotation',
    'Commentary',
    'Midrash',
    'Targum',
    'Reference',
    'Allusion',
    'Summary',
    'Ein Mishpat / Ner Mitzvah',
    'Sefer HaMitzvot',
    'Liturgy',
    'Related',
    'Related (type not stated)',
  ];
  function typeLabel(t) {
    var k = String(t || '')
      .trim()
      .toLowerCase();
    return Object.hasOwn(TYPES, k) ? TYPES[k] : 'Related (type not stated)';
  }
  // rfc 4180: quoted fields may hold commas, doubled quotes and line breaks
  function parseCsv(text) {
    var rows = [],
      row = [],
      f = '',
      q = false,
      i = 0,
      c;
    text = String(text || '').replace(/^﻿/, '');
    for (; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            f += '"';
            i++;
          } else q = false;
        } else f += c;
      } else if (c === '"') q = true;
      else if (c === ',') {
        row.push(f);
        f = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(f);
        f = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else f += c;
    }
    if (f !== '' || row.length) {
      row.push(f);
      rows.push(row);
    }
    return rows;
  }
  // "genesis 1:3-5" -> { book:'genesis', sec:'1', seg:'3', addr:'1:3-5', sectionOnly:false }; "berakhot 2a" -> sec '2a'; a book name alone has no address
  function parseRef(ref) {
    ref = String(ref == null ? '' : ref);
    var m = /^(.*?)\s+(\d+[ab]?(?:[:.]\d+)*(?:-\d+[ab]?(?:[:.]\d+)*)?)$/.exec(
      String(ref || '').trim()
    );
    if (!m)
      return { book: String(ref || '').trim(), sec: '', seg: '', addr: '', sectionOnly: true };
    var first = m[2].split('-')[0].split(/[:.]/);
    return {
      book: m[1],
      sec: first[0],
      seg: first[1] || '',
      addr: m[2],
      sectionOnly: first.length < 2,
    };
  }
  // the graph uses indexed book titles, require the same title and address after a lookup
  function editionTarget(ref, result) {
    if (!result || result.status !== 'exact' || !Array.isArray(result.candidates) ||
        result.candidates.length !== 1 || typeof ref !== 'string' || ref.length > 300) return null;
    var target = parseRef(ref), c = result.candidates[0];
    if (!c || !c.verified || target.book !== c.edition || !/^[1-9]\d*:[1-9]\d*$/.test(target.addr) ||
        target.sec !== c.section || Number(target.seg) !== c.segment || c.lines ||
        !/^book\.html\?[^#\s]+$/.test(c.url)) return null;
    var params = new URLSearchParams(c.url.slice(10));
    if (params.getAll('ref').length !== 1 || params.getAll('seg').length !== 1 ||
        params.get('ref') !== target.sec || params.get('seg') !== target.seg ||
        params.getAll('name').length !== 1 || params.get('name') !== c.title) return null;
    return c;
  }
  // rows: array of arrays with a header (citation 1, citation 2, conection type [sic, as in the dataset], ...); opts.has(book) says which books the library carries
  function buildEdges(rows, opts) {
    opts = opts || {};
    var has =
      opts.has ||
      function () {
        return true;
      };
    var head = (rows[0] || []).map(function (h) {
      return String(h).trim().toLowerCase();
    });
    var a = head.indexOf('citation 1'),
      b = head.indexOf('citation 2'),
      t = head.findIndex(function (h) {
        return /^con+e?ction type$/.test(h) || h === 'connection type';
      });
    if (a < 0 || b < 0)
      throw new Error('This links file has no "Citation 1" and "Citation 2" columns.');
    var shards = Object.create(null),
      seen = Object.create(null),
      stats = { rows: 0, kept: 0, duplicates: 0, skipped: 0, unknownTypes: Object.create(null) };
    function put(own, other, type, dir) {
      var p = parseRef(own);
      if (!has(p.book)) return false;
      var label = typeLabel(type);
      var key = own + '\u0001' + other + '\u0001' + label;
      if (seen[key]) {
        stats.duplicates++;
        return false;
      }
      seen[key] = 1;
      if (p.book === '__proto__' || p.book === 'constructor' || p.book === 'prototype')
        return false;
      var sh = (shards[p.book] = shards[p.book] || Object.create(null));
      (sh[p.sec || '_'] = sh[p.sec || '_'] || []).push({ r: own, o: other, t: label, d: dir });
      return true;
    }
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i];
      stats.rows++;
      var c1 = String(r[a] || '').trim(),
        c2 = String(r[b] || '').trim();
      if (!c1 || !c2 || c1 === c2 || c1.length > 300 || c2.length > 300) {
        stats.skipped++;
        continue;
      }
      var ty = t >= 0 ? r[t] : '';
      if (typeLabel(ty) === 'Related (type not stated)')
        stats.unknownTypes[String(ty || '')] = (stats.unknownTypes[String(ty || '')] || 0) + 1;
      // one row is one relation: it is listed at both ends (out at the first, in at the second); the same pair in the opposite order is the same relation
      var ok1 = put(c1, c2, ty, 'out'),
        ok2 = put(c2, c1, ty, 'in');
      if (ok1 || ok2) stats.kept++;
    }
    return { shards: shards, stats: stats };
  }
  // the edges that touch a place: ref "genesis 1:3" matches a link at that verse, at a range that includes it, or at the whole chapter; groups come out in a fixed reading order
  function forRef(shard, ref) {
    var p = parseRef(ref),
      list = (shard && shard[p.sec || '_']) || [],
      groups = Object.create(null);
    if (!Array.isArray(list)) return [];
    list.forEach(function (e) {
      if (!e || typeof e.r !== 'string' || typeof e.o !== 'string' || !ORDER.includes(e.t)) return;
      var q = parseRef(e.r);
      if (q.book !== p.book || q.sec !== p.sec) return;
      if (p.seg && q.seg && !covers(q.addr, p.addr)) return;
      (groups[e.t] = groups[e.t] || []).push(e);
    });
    return ORDER.filter(function (k) {
      return groups[k];
    }).map(function (k) {
      return {
        type: k,
        edges: groups[k].sort(function (x, y) {
          return x.o < y.o ? -1 : x.o > y.o ? 1 : 0;
        }),
      };
    });
  }
  // a sibling comment is not evidence for this comment, a range across chapters needs its own mapping before it can be used
  function covers(addr, target) {
    var range = addr.split('-');
    var from = range[0].split(/[:.]/), at = target.split(/[:.]/);
    if (from[0] !== at[0]) return false;
    var last = from.length - 1;
    var to = range[1] ? range[1].split(/[:.]/) : from;
    if (to.length === 1) to = from.slice(0, last).concat(to);
    if (to.length !== from.length || Number(to[last]) < Number(from[last])) return false;
    for (var i = 0; i < last; i++) {
      if (from[i] !== to[i] || (i < at.length && from[i] !== at[i])) return false;
    }
    return at.length <= last || (Number(at[last]) >= Number(from[last]) &&
      Number(at[last]) <= Number(to[last]));
  }
  var api = {
    typeLabel: typeLabel,
    parseCsv: parseCsv,
    parseRef: parseRef,
    buildEdges: buildEdges,
    forRef: forRef,
    editionTarget: editionTarget,
    ORDER: ORDER,
  };
  root.IYUN_RELATED = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
