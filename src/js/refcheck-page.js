// reference checker page (ai-01): resolves the typed place with the shared resolver, loads that tractate from this site only, and reports word for word results, a missing text or an unclear reference is said plainly and nothing is guessed
(function () {
  'use strict';
  var C = window.IYUN_REFCHECK,
    R = window.IYUN_REF;
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, text) {
    var n = document.createElement(tag);
    if (text != null) n.textContent = text;
    return n;
  }
  function json(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('missing ' + url);
      return r.json();
    });
  }
  function script(src) {
    return new Promise(function (ok, bad) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = bad;
      document.head.appendChild(s);
    });
  }
  // the dapim of a tractate and the edition names, or null when this library does not hold it
  function tractate(title) {
    if (title === 'Berakhot')
      return (window.IYUN_DAFS ? Promise.resolve() : script('daf-data.js')).then(function () {
        return {
          dapim: window.IYUN_DAFS,
          sources: {
            gemara:
              'Vilna Talmud (public domain), digitized on Hebrew Wikisource (CC BY-SA), via the Sefaria open export',
          },
        };
      });
    return json('texts/names.json')
      .then(function (n) {
        var id = n && n.dafs && n.dafs[title];
        return id ? json('texts/daf/' + id + '.json') : null;
      })
      .then(function (j) {
        return j && j.dapim ? { dapim: j.dapim, sources: j.sources || {} } : null;
      });
  }
  function show(where, verdict) {
    $('rc-out').hidden = false;
    $('rc-where').textContent = where || '';
    $('rc-source').textContent = '';
    $('rc-verdict').textContent = verdict || '';
    $('rc-parts').textContent = '';
    $('rc-else').textContent = '';
    $('rc-note').textContent = C.NOTE +
      ' Matching ignores vowels and punctuation. Locations show the first best match in each part.';
  }
  function link(text, url) {
    var a = el('a', text);
    a.href = url;
    return a;
  }
  var generation = 0;
  async function checkBook(ref, quote, request) {
    show('Checking ' + ref + '.', 'Loading the text.');
    try {
      var verified = await R.verify(ref);
      if (request !== generation) return;
      if (verified.status !== 'exact' && verified.status !== 'section')
        return show('', verified.message || 'No unique verified text matches this reference.');
      var c = verified.candidates[0], lib = window.IYUN_LIB;
      if (!lib || !c || !c.verified || !c.edition)
        return show('', 'This reference is not mapped to a checked edition.');
      if (c.verse != null)
        return show('', 'This commentary is indexed by chapter. Remove the verse to check the whole chapter.');
      var record = await lib.book(c.edition);
      var item = (record.outline || []).find(function(o) { return String(o.id) === c.section; });
      if (!item) throw Error('Missing section');
      var section = await lib.section(record,item);
      if (request !== generation) return;
      var result = C.checkSection(section, c.lines ? null : c.segment, quote, c.lines);
      if (!result) return show('Checking ' + c.ref + '.', 'The requested Hebrew text is unavailable in this edition.');
      show('Checked ' + c.ref + ' (displayed reader ' + (c.lines ? 'halachah' : c.segment == null ? 'section' : 'line') + ').', C.LABEL[result.status] + '.');
      $('rc-source').textContent = 'Edition: ' + c.edition + '; ' + lib.licenseText(record.heV,'Hebrew edition metadata unavailable.');
      $('rc-parts').appendChild(el('li','Hebrew: ' + C.LABEL[result.status] +
        (result.status === 'partial' ? ' (' + result.run + ' of ' + result.total + ' words in a row)' : '') + '.'));
      if (result.firstLine) {
        var where = result.firstLine === result.lastLine
          ? 'Line ' + result.firstLine
          : 'Lines ' + result.firstLine + '–' + result.lastLine;
        $('rc-parts').appendChild(el('li', where + ' in the displayed section.'));
      }
      $('rc-else').appendChild(link('Open the checked section in the reader',c.url));
    } catch(e) {
      if (request === generation) show('', 'The edition could not be loaded. Check your connection and try again.');
    }
  }
  function check(ref, quote) {
    var request = ++generation;
    var r = R.resolve(ref), count = C.words(quote).length;
    if (!count) return show('', 'Paste the quoted Hebrew or Aramaic words first.');
    if (/[a-z0-9]/i.test(quote))
      return show('', 'Use only the quoted Hebrew or Aramaic words. Remove numbers and English text.');
    if (count > C.MAX_QUOTE_WORDS) return show('', 'Use at most ' + C.MAX_QUOTE_WORDS + ' words per check. The full quote was not verified.');
    if (r.status === 'unavailable' || r.status === 'unverified') return checkBook(ref, quote, request);
    if (r.status === 'ambiguous')
      return show(
        '',
        'More than one text matches. Add the tractate name, for example Berakhot 2a.'
      );
    var c = r.candidates[0];
    if (c.kind !== 'daf')
      return show(
        '',
        'This check works on one daf of the Talmud Bavli. Type a tractate and a daf, for example Berakhot 2a.'
      );
    var daf = c.daf, title = c.title;
    show('Checking ' + c.ref + '.', 'Loading the text.');
    tractate(title).then(
      function (t) {
        if (request !== generation) return;
        if (!t)
          return show(
            'Checking ' + c.ref + '.',
            'This library does not hold the text of ' +
              title +
              ', so the quotation cannot be checked here.'
          );
        var d = t.dapim.filter(function (x) {
          return x.dafEn === daf;
        })[0];
        if (!d)
          return show('Checking ' + c.ref + '.', 'This library has no text for ' + c.ref + '.');
        var res = C.checkDaf(d, quote, c.layer);
        if (!res.parts.some(function (p) { return p.available; }))
          return show('Checking ' + c.ref + '.', 'The requested text is unavailable on this daf.');
        show('Checked ' + c.ref + '.', C.LABEL[res.best] + '.');
        var credit =
          (c.layer && title !== 'Berakhot' ? [c.layer.toLowerCase()] : ['gemara', 'rashi', 'tosafot'])
            .map(function (k) {
              return t.sources[k];
            })
            .filter(Boolean)
            .join('; ');
        $('rc-source').textContent = credit ? 'Texts: ' + credit + '.' : 'Edition metadata unavailable.';
        var ul = $('rc-parts');
        res.parts.forEach(function (p) {
          ul.appendChild(
            el(
              'li',
              p.part +
                ': ' +
                (p.available ? C.LABEL[p.status] : 'Text unavailable') +
                (p.comment ? ' in comment ' + p.comment : '') +
                (p.start != null ? ' (words ' + (p.at + 1) + '–' + (p.at + p.run) + ')' : '') +
                (p.status === 'partial'
                  ? ' (' + p.run + ' of ' + p.total + ' words in a row)'
                  : '') +
                '.'
            )
          );
          // only the bundled vilna text has a fixed credit here, never use a guessed edition for an excerpt
          if (title === 'Berakhot' && p.start != null && p.status === 'exact') {
            var source = d[p.part.toLowerCase()];
            if (p.comment) {
              var item = source[p.comment - 1];
              source = (item.dh || '') + ' ' + (item.text || '');
            }
            var sample = el('bdi', source.slice(p.start, p.end));
            sample.dir = 'rtl';
            var li = ul.lastElementChild;
            li.append(el('br'), sample, el('br'), el('small', c.ref + ' · ' + t.sources.gemara));
          }
        });
        if (res.best !== 'exact') {
          var more = C.findElsewhere(t.dapim, quote, daf, c.layer),
            p = $('rc-else');
          if (more.length) {
            p.appendChild(
              document.createTextNode('The whole quotation is found word for word on: ')
            );
            more.forEach(function (x, i) {
              if (i) p.appendChild(document.createTextNode(', '));
              p.appendChild(
                link(
                  (c.layer ? c.layer + ', ' : '') + title + ' ' + x,
                  'gemara.html?tractate=' +
                    encodeURIComponent(title) +
                    '&daf=' +
                    encodeURIComponent(x)
                )
              );
            });
            p.appendChild(document.createTextNode('.'));
          } else
            p.textContent =
              'No complete match in the available text on other dapim of ' +
              title +
              ' either.';
        } else {
          $('rc-else').appendChild(link('Open ' + c.ref + ' in the reader', c.url));
        }
      },
      function () {
        if (request !== generation) return;
        show(
          'Checking ' + c.ref + '.',
          'The text could not be loaded. Check your connection and try again.'
        );
      }
    );
  }
  $('rc-form').addEventListener('submit', function (e) {
    e.preventDefault();
    check($('rc-ref').value, $('rc-quote').value);
  });
})();
