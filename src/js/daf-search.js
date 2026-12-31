// search across every tractate of the bavli at once, using the index scripts/build-search-index.mjs writes to texts/search/, only the parts a search needs get fetched, and when loaded in node it exports the same helpers for the build and the tests
(function (root) {
  'use strict';
  var PREFIX_LETTERS = 'ושהבכלמד';
  var SOURCES = ['GEMARA', 'RASHI', 'TOSAFOT'];

  // bump when normalize() changes: the index records the version it was built with, so a page and an index that disagree are noticed (fnd-04/rdr-04)
  var NORMALIZER_VERSION = 3;
  // vowels and cantillation, and the invisible characters some editions have inside a word (the tanach's ירושלם has a joiner before its last letter), left in they would cut the word in two
  var MARKS = /[\u0591-\u05C7\u0300-\u036F\u200B-\u200F\u2060\uFEFF]/g;
  // drops vowels, cantillation and punctuation so only hebrew letters and single spaces are left, index and search both go through this so they always agree, presentation forms (ﬡ, שׁ, ﭏ) are folded to plain letters first (nfkc), a gershayim/geresh/quote between two letters is the inside of an abbreviation and is dropped so רמב"ם stays one word, and every other mark (maqaf, paseq, sof pasuq, colon, dash, slash, bracket, comma) separates words instead of gluing them together
  function normalize(text) {
    var t = String(text || '');
    if (t.normalize) t = t.normalize('NFKC');
    return t
      .replace(/[\u05BE\u05C0\u05C3]/g, ' ')
      .replace(MARKS, '')
      .replace(/([\u05D0-\u05EA])["'\u05F3\u05F4\u2018\u2019\u201C\u201D]+(?=[\u05D0-\u05EA])/g, '$1')
      .replace(/[^\u05D0-\u05EA\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  // the text as printed, for the snippets: only tags, entities and vowels are taken out, so an abbreviation keeps its marks (א"ר, רש"י); normalize() of this is normalize() of the text itself
  function displayHe(text) {
    var t = String(text || '');
    if (t.normalize) t = t.normalize('NFKC');
    return t
      .replace(/<[^>]*>/g, ' ')
      .replace(/&#?\w+;/g, ' ')
      .replace(/[\u05BE\u05C0\u05C3]/g, ' ')
      .replace(MARKS, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  // normalize() letter by letter with where each kept letter stands in the shown text, as normalizeEnMap does for english; text from an index of bare letters comes out as it went in
  function normalizeHeMap(shown) {
    var parts = [],
      map = [],
      space = true,
      isLetter = function (code) {
        return code >= 0x5d0 && code <= 0x5ea;
      },
      isMark = function (code) {
        return code === 0x22 || code === 0x27 || code === 0x5f3 || code === 0x5f4 || code === 0x2018 || code === 0x2019 || code === 0x201c || code === 0x201d;
      };
    for (var i = 0; i < shown.length; i++) {
      var code = shown.charCodeAt(i);
      if (isLetter(code)) {
        parts.push(shown[i]);
        map.push(i);
        space = false;
        continue;
      }
      // quote marks inside a word are dropped, anything else ends the word
      if (isMark(code) && i && isLetter(shown.charCodeAt(i - 1))) {
        var j = i;
        while (isMark(shown.charCodeAt(j))) j++;
        if (isLetter(shown.charCodeAt(j))) {
          i = j - 1;
          continue;
        }
      }
      if (!space) {
        parts.push(' ');
        map.push(i);
        space = true;
      }
    }
    if (parts[parts.length - 1] === ' ') {
      parts.pop();
      map.pop();
    }
    return { text: parts.join(''), map: map };
  }
  function wordsOf(text) {
    var n = normalize(text);
    return n ? n.split(' ') : [];
  }
  // the forms a word is listed under: itself, and the word with up to 2 attached front letters taken off (as long as 2+ letters are left)
  function variants(word) {
    var out = [word];
    for (var i = 0; i < 2 && word.length - i > 2 && PREFIX_LETTERS.indexOf(word[i]) >= 0; i++)
      out.push(word.slice(i + 1));
    return out;
  }
  // words are grouped into files by their first 2 letters, file name uses each letters place in the alphabet so urls stay plain ascii
  function shardKey(word) {
    var key = '';
    for (var i = 0; i < 2 && i < word.length; i++) {
      var n = word.charCodeAt(i) - 0x05d0;
      key += (n < 10 ? '0' : '') + n;
    }
    return key;
  }
  // a posting is one number: the amuds place in the whole bavli x 4, plus the source (0 gemara, 1 rashi, 2 tosafot) lists are sorted and saved as the gaps between numbers (keeps the files small)
  function encodePostings(sorted) {
    var out = [],
      prev = 0;
    sorted.forEach(function (n) {
      out.push(n - prev);
      prev = n;
    });
    return out;
  }
  function decodePostings(gaps) {
    var out = [],
      n = 0;
    (gaps || []).forEach(function (g) {
      n += g;
      out.push(n);
    });
    return out;
  }
  function intersect(a, b) {
    var out = [],
      i = 0,
      j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        out.push(a[i]);
        i++;
        j++;
      } else if (a[i] < b[j]) i++;
      else j++;
    }
    return out;
  }
  // query words worth looking up, 1 letter words are left out b/c they match almost everything (the exact phrase check still includes them)
  function queryWords(q) {
    var seen = {};
    return wordsOf(q).filter(function (w) {
      if (w.length < 2 || seen[w]) return false;
      seen[w] = true;
      return true;
    });
  }
  // up to `around` letters on each side of the match, cut at word edges
  function snippet(text, at, length, around) {
    around = around || 40;
    var s = Math.max(0, at - around),
      e = Math.min(text.length, at + length + around);
    if (s > 0) s = text.indexOf(' ', s) + 1 || s;
    if (e < text.length) e = text.lastIndexOf(' ', e) > at + length ? text.lastIndexOf(' ', e) : e;
    return {
      before: (s > 0 ? '… ' : '') + text.slice(s, at),
      match: text.slice(at, at + length),
      after: text.slice(at + length, e) + (e < text.length ? ' …' : ''),
    };
  }

  // which pair file a word pair lives in (simple FNV-1a hash so the build + the page agree)
  function pairBucket(key, buckets) {
    var h = 0x811c9dc5;
    for (var i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h % buckets;
  }
  // where the phrase starts in the text, or -1; the phrase has to end at the end of a word, and can only start inside a word when what is before it is one of the front letters the index takes off, same rule the index uses so every match is also an index candidate
  function findPhrase(text, phrase) {
    var at = text.indexOf(phrase);
    while (at >= 0) {
      var end = at + phrase.length;
      if (end === text.length || text[end] === ' ') {
        var start = text.lastIndexOf(' ', at - 1) + 1;
        if (start === at) return at;
        var word = text.slice(
          start,
          text.indexOf(' ', start) < 0 ? text.length : text.indexOf(' ', start)
        );
        if (variants(word).indexOf(word.slice(at - start)) > 0) return at;
      }
      at = text.indexOf(phrase, at + 1);
    }
    return -1;
  }

  // common names and terms written in english letters -> the hebrew word to search for, the talmud text is hebrew, so an english query finds nothing unless it is one of these well known words (a short list of plain dictionary equivalents, nothing translated)
  var GLOSSARY = [
    [['shema', 'shma'], 'שמע'],
    [['kriat shema', 'krias shema', 'keriat shema'], 'קריאת שמע'],
    [['brachot', 'berachot', 'berakhot', 'berachos', 'brachos'], 'ברכות'],
    [['shabbat', 'shabbos', 'shabbath', 'shabbas'], 'שבת'],
    [['tefillah', 'tefila', 'tfilah'], 'תפלה'],
    [['tefillin', 'tfillin', 'tefilin'], 'תפילין'],
    [['tzitzit', 'tzitzis', 'tzizit'], 'ציצית'],
    [['mezuzah', 'mezuza'], 'מזוזה'],
    [['sukkah', 'sukka', 'succah'], 'סוכה'],
    [['lulav'], 'לולב'],
    [['esrog', 'etrog'], 'אתרוג'],
    [['matzah', 'matza', 'matzo'], 'מצה'],
    [['chametz', 'hametz'], 'חמץ'],
    [['kiddush'], 'קידוש'],
    [['havdalah', 'havdala'], 'הבדלה'],
    [['kohen', 'cohen'], 'כהן'],
    [['levi', 'levite'], 'לוי'],
    [['korban', 'korbanos', 'korbanot'], 'קרבן'],
    [['terumah', 'trumah'], 'תרומה'],
    [['maaser'], 'מעשר'],
    [['shemitah', 'shmita', 'shmitah'], 'שמיטה'],
    [['bris', 'brit'], 'ברית'],
    [['milah', 'mila'], 'מילה'],
    [['tzedakah', 'tzedaka'], 'צדקה'],
    [['lashon hara'], 'לשון הרע'],
    [['kedusha', 'kedushah'], 'קדושה'],
    [['niddah', 'nidah'], 'נדה'],
    [['ketubah', 'kesubah', 'ketuba'], 'כתובה'],
    [['get'], 'גט'],
    [['chuppah', 'chupah'], 'חופה'],
    [['kavod'], 'כבוד'],
    [['shalom'], 'שלום'],
    [['torah', 'tora'], 'תורה'],
    [['mitzvah', 'mitzva', 'mitzvos', 'mitzvot'], 'מצוה'],
    [['halacha', 'halachah', 'halakha'], 'הלכה'],
    [['aggadah', 'agada', 'aggada'], 'אגדה'],
    [['mishnah', 'mishna'], 'משנה'],
    [['gemara', 'gemora'], 'גמרא'],
    [['avraham', 'abraham'], 'אברהם'],
    [['moshe', 'moses'], 'משה'],
    [['dovid', 'david'], 'דוד'],
    [['yaakov', 'jacob'], 'יעקב'],
    [['yitzchak', 'isaac'], 'יצחק'],
    [['rabbi akiva', 'rabbi akiba'], 'רבי עקיבא'],
    [['rabbi eliezer'], 'רבי אליעזר'],
    [['rabbi meir'], 'רבי מאיר'],
    [['rabbi yehuda'], 'רבי יהודה'],
    [['rabban gamliel'], 'רבן גמליאל'],
    [['hillel'], 'הלל'],
    [['shammai', 'shamai'], 'שמאי'],
  ];
  // "sh'ma" / "shema" -> "שמע", only for a query with no hebrew letters in it; null when the word is not in the list
  function transliterate(q) {
    if (!q || /[֐-׿]/.test(q)) return null;
    var key = String(q)
      .toLowerCase()
      .replace(/['’`\-]/g, '')
      .replace(/[^a-z ]+/g, ' ')
      .trim()
      .replace(/\s+/g, ' ');
    if (!key) return null;
    for (var i = 0; i < GLOSSARY.length; i++)
      if (GLOSSARY[i][0].indexOf(key) >= 0) return GLOSSARY[i][1];
    return null;
  }

  // english: the same index design for the english translations (gemara, rashi, tosafot), words are lowercased letters and digits, there are no prefix forms, and a phrase must match whole words, very common words are left out of a query unless it is only those
  var STOP = {};
  'the of and a an to in is it that this for on as be by or are was with not he his from at but they if what which who one said'
    .split(' ')
    .forEach(function (w) {
      STOP[w] = true;
    });
  function normalizeEn(text) {
    return String(text || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&[a-z]+;/g, ' ')
      .toLowerCase()
      .replace(/[‘’ʼ`']/g, '')
      .replace(/[^a-z0-9\s]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  // english passages are stored as shown, tags and entities taken out and spaces closed up, so a snippet keeps its capitals and hyphens (L-rd, G-d), normalizeEn of this is the same as normalizeEn of the source
  function displayEn(text) {
    return String(text || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&[a-z]+;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  // normalizeEn letter by letter, with where each kept letter stands in the shown text, so a match found in the normalized text can be cut from the shown one, an already normalized passage (older index) maps to itself
  function normalizeEnMap(shown) {
    var out = '',
      map = [];
    var parts = [],
      space = true;
    for (var i = 0; i < shown.length; i++) {
      var code = shown.charCodeAt(i);
      // apostrophes are dropped, as in normalizeEn (‘ ’ ʼ ` ')
      if (code === 0x2018 || code === 0x2019 || code === 0x2bc || code === 0x60 || code === 0x27) continue;
      if (code >= 65 && code <= 90) code += 32;
      // the kelvin sign and dotted capital i lower to a plain letter in normalizeEn
      else if (code === 0x212a) code = 107;
      else if (code === 0x130) {
        // lowers to i plus a combining dot, which normalizeEn turns into a space
        parts.push('i', ' ');
        map.push(i, i);
        space = true;
        continue;
      }
      if ((code >= 97 && code <= 122) || (code >= 48 && code <= 57)) {
        parts.push(String.fromCharCode(code));
        map.push(i);
        space = false;
      } else if (!space) {
        parts.push(' ');
        map.push(i);
        space = true;
      }
    }
    out = parts.join('');
    if (out.charAt(out.length - 1) === ' ') {
      out = out.slice(0, -1);
      map.pop();
    }
    return { text: out, map: map };
  }
  function wordsOfEn(text) {
    var n = normalizeEn(text);
    return n ? n.split(' ') : [];
  }
  function shardKeyEn(word) {
    var key = '';
    for (var i = 0; i < 2 && i < word.length; i++) {
      var c = word.charAt(i);
      key += /[a-z0-9]/.test(c) ? c : '_';
    }
    return key;
  }
  function queryWordsEn(q) {
    var seen = {},
      all = [],
      keep = [];
    wordsOfEn(q).forEach(function (w) {
      if (w.length < 2 || seen[w]) return;
      seen[w] = true;
      all.push(w);
      if (!STOP[w]) keep.push(w);
    });
    return keep.length ? keep : all;
  }
  function findPhraseEn(text, phrase) {
    var at = text.indexOf(phrase);
    while (at >= 0) {
      var end = at + phrase.length;
      if ((at === 0 || text[at - 1] === ' ') && (end === text.length || text[end] === ' '))
        return at;
      at = text.indexOf(phrase, at + 1);
    }
    return -1;
  }
  // english queries match when every word is in the passage, in any order; a query in "quotes" must match as an exact phrase, returns where the first query word stands (and its length) or null when some word is missing
  function findAllWordsEn(text, words) {
    var first = null;
    for (var i = 0; i < words.length; i++) {
      var at = findPhraseEn(text, words[i]);
      if (at < 0) return null;
      if (!first || at < first.at) first = { at: at, len: words[i].length };
    }
    return first;
  }
  // everything a language needs, so one search engine serves hebrew and english
  var LANGS = {
    he: {
      normalize: normalize,
      display: displayHe,
      normalizeMap: normalizeHeMap,
      NORMALIZER_VERSION: NORMALIZER_VERSION,
      wordsOf: wordsOf,
      queryWords: queryWords,
      shardKey: shardKey,
      findPhrase: findPhrase,
      SOURCES: SOURCES,
    },
    en: {
      normalize: normalizeEn,
      display: displayEn,
      normalizeMap: normalizeEnMap,
      wordsOf: wordsOfEn,
      queryWords: queryWordsEn,
      shardKey: shardKeyEn,
      findPhrase: findPhraseEn,
      findAllWords: findAllWordsEn,
      SOURCES: SOURCES,
    },
  };

  // tanach and mishnah: a place is one verse or one mishnah, and a verse with a word read otherwise than written is listed both ways
  LANGS.books = Object.assign({}, LANGS.he, { SOURCES: ['TEXT', 'WRITTEN'] });

  var shared = {
    SOURCES: SOURCES,
    normalize: normalize,
    NORMALIZER_VERSION: NORMALIZER_VERSION,
    wordsOf: wordsOf,
    variants: variants,
    shardKey: shardKey,
    encodePostings: encodePostings,
    decodePostings: decodePostings,
    intersect: intersect,
    queryWords: queryWords,
    snippet: snippet,
    pairBucket: pairBucket,
    findPhrase: findPhrase,
    transliterate: transliterate,
    normalizeEn: normalizeEn,
    wordsOfEn: wordsOfEn,
    shardKeyEn: shardKeyEn,
    queryWordsEn: queryWordsEn,
    findPhraseEn: findPhraseEn,
    LANGS: LANGS,
  };
  // the search itself, `base` is where the index lives and `fetchJson` can be swapped in tests
  function createSearch(base, fetchJson, lang) {
    var L = LANGS[lang] || LANGS.he;
    base = base || (lang === 'en' ? 'texts/search-en/' : lang === 'books' ? 'texts/search-books/' : 'texts/search/');
    fetchJson =
      fetchJson ||
      function (url) {
        return fetch(url).then(function (r) {
          if (!r.ok) throw new Error('missing ' + url);
          return r.json();
        });
      };
    var files = {},
      texts = {},
      textOrder = [],
      TEXT_KEEP = 300,
      manifestPromise = null;
    function load(name) {
      if (!files[name])
        files[name] = fetchJson(base + name).catch(function (e) {
          delete files[name];
          throw e;
        });
      return files[name];
    }
    // text files are many + only read once per search so only the last few hundred stay in memory
    function loadText(name) {
      if (texts[name]) return texts[name];
      var loading = (texts[name] = fetchJson(base + name).catch(function (e) {
        delete texts[name];
        if (textOrder.indexOf(name) >= 0) textOrder.splice(textOrder.indexOf(name), 1);
        throw e;
      }));
      textOrder.push(name);
      if (textOrder.length > TEXT_KEEP) delete texts[textOrder.shift()];
      return loading;
    }
    // the manifest names the folder the rest of the index files are in, so an old manifest and new files can never get mixed
    function manifest() {
      if (!manifestPromise)
        manifestPromise = fetchJson(base + 'manifest.json').then(
          function (m) {
            m.dir = m.dir || '';
            // an index built before the normalizer was versioned counts as version 1; a mismatch is reported (stale()), search still runs
            m.stale = (m.normalizer || 1) !== NORMALIZER_VERSION && lang !== 'en';
            return m;
          },
          function (e) {
            manifestPromise = null;
            throw e;
          }
        );
      return manifestPromise;
    }
    // every posting for a word, under any of the forms it was listed under
    function postingsFor(word, m) {
      var key = L.shardKey(word);
      if (m.shards.indexOf(key) < 0) return Promise.resolve([]);
      return load(m.dir + 'w/' + key + '.json').then(function (shard) {
        return decodePostings(shard[word]);
      });
    }
    // pair lists only exist for common words, both in at least m.pairMin places, b/c rare words already narrow a search
    function postingsForPair(left, right, m) {
      var key = left + ' ' + right;
      return load(m.dir + 'p/' + pairBucket(key, m.pairBuckets) + '.json').then(function (bucket) {
        return decodePostings(bucket[key]);
      });
    }
    // which tractate + amud a place number belongs to
    function locate(m, place) {
      var lo = 0,
        hi = m.tractates.length - 1;
      while (lo < hi) {
        var mid = (lo + hi + 1) >> 1;
        if (m.tractates[mid].start <= place) lo = mid;
        else hi = mid - 1;
      }
      var t = m.tractates[lo];
      return { tractate: t.title, he: t.he, daf: t.amudim[place - t.start], kind: t.kind, edition: t.edition };
    }
    // finds the places that have every query word and every pair of neighbouring common words resolves with a result whose more() checks the exact phrase against the text, an english-letter query that is a known word is searched as its hebrew, and the result says what was actually searched
    function search(q) {
      // an english-letter query that is a known word searches the hebrew index; the english engine never maps
      var he = L !== LANGS.en ? transliterate(q) : null;
      return searchHebrew(he || q).then(function (result) {
        result.query = he || q;
        result.asked = he ? q : '';
        return result;
      });
    }
    function searchHebrew(q) {
      var phrase = L.normalize(q),
        all = L.wordsOf(q),
        words = L.queryWords(q),
        // hebrew is always an exact phrase; english is any order unless the query is in "quotes"
        exact = L !== LANGS.en || /^\s*["\u201c].+["\u201d]\s*$/.test(q);
      if (!words.length) return Promise.resolve(emptyResult());
      return manifest().then(function (m) {
        return Promise.all(
          words.map(function (w) {
            return postingsFor(w, m);
          })
        ).then(function (lists) {
          var count = {};
          words.forEach(function (w, i) {
            count[w] = lists[i].length;
          });
          var pairs = [];
          if (m.pairMin)
            for (var i = 0; i + 1 < all.length; i++) {
              var a = all[i],
                b = all[i + 1];
              if (count[a] >= m.pairMin && count[b] >= m.pairMin)
                pairs.push(postingsForPair(a, b, m));
            }
          return Promise.all(pairs).then(function (pairLists) {
            var every = lists.concat(pairLists).sort(function (x, y) {
              return x.length - y.length;
            });
            return resultFor(m, phrase, every.reduce(intersect), exact ? null : words);
          });
        });
      });
    }
    function emptyResult() {
      return {
        candidates: 0,
        scanned: 0,
        done: true,
        cancel: function () {},
        more: function () {
          return Promise.resolve([]);
        },
      };
    }
    function fileOf(m, posting) {
      return (
        m.dir + 't/' + (posting & 3) + '/' + Math.floor((posting >> 2) / m.chunkSize) + '.json'
      );
    }
    // more(n, opts) resolves with up to n more hits, stops early after opts.budget places (so a phrase with few hits cannot keep a phone busy) or after cancel(), opts.onProgress(scanned, candidates) gets called as it goes, a few text files are fetched ahead at a time
    function resultFor(m, phrase, places, anyOrder) {
      var next = 0,
        cancelled = false,
        lastHit = -1,
        lastFile = '',
        kept = [],
        AHEAD = 8;
      var result = {
        candidates: places.length,
        scanned: 0,
        done: !places.length,
        cancel: function () {
          cancelled = true;
        },
        more: function (n, opts) {
          opts = opts || {};
          var budget = opts.budget || Infinity,
            checked = 0,
            hits = kept;
          kept = [];
          function step() {
            if (cancelled || hits.length >= n || next >= places.length || checked >= budget) {
              result.done = next >= places.length;
              result.scanned = next;
              return Promise.resolve(hits);
            }
            var wanted = {}, first = fileOf(m, places[next]);
            // looked at once for each file, or a file that does not load would be asked for again at every place before it
            if (first !== lastFile)
              for (var k = next; k < places.length && Object.keys(wanted).length < AHEAD; k++)
                wanted[fileOf(m, places[k])] = true;
            lastFile = first;
            // one that fails is asked for again when its place comes up
            Object.keys(wanted).forEach(function (name) { loadText(name).catch(function () {}); });
            var posting = places[next++],
              place = posting >> 2,
              source = posting & 3;
            checked++;
            return loadText(fileOf(m, posting)).catch(function (e) {
              // nothing is lost when the connection drops: this place and the matches found so far wait for the next call
              next--;
              kept = hits;
              throw e;
            }).then(function (chunk) {
              if (cancelled) return step();
              var shown = chunk[place % m.chunkSize] || '',
                aligned = L.normalizeMap ? L.normalizeMap(shown) : null,
                text = aligned ? aligned.text : shown,
                found = anyOrder ? L.findAllWords(text, anyOrder) : null,
                at = anyOrder ? (found ? found.at : -1) : L.findPhrase(text, phrase),
                len = anyOrder && found ? found.len : phrase.length;
              // matches are found in the normalized text and cut from the shown text
              if (at >= 0 && aligned) {
                var end = aligned.map[at + len - 1] + 1;
                at = aligned.map[at];
                len = end - at;
                // the mark that closes a shortened word (וכו', ר') belongs to it
                if (lang !== 'en' && /['\u05F3\u2019]/.test(shown.charAt(at + len))) len++;
                text = shown;
              }
              // a verse listed as read and as written counts once
              if (at >= 0 && !(m.tractates[0].kind && place === lastHit)) {
                lastHit = place;
                var where = locate(m, place);
                hits.push({
                  tractate: where.tractate,
                  he: where.he,
                  daf: where.daf,
                  kind: where.kind,
                  edition: where.edition,
                  source: L.SOURCES[source],
                  lang: lang === 'en' ? 'en' : 'he',
                  snippet: snippet(text, at, len),
                });
              }
              if (opts.onProgress && checked % 20 === 0) opts.onProgress(next, places.length);
              return step();
            });
          }
          return step();
        },
      };
      return result;
    }
    // true when the index was built with a different normalizer than this page uses, so some words with unusual punctuation or presentation forms may not match until the index is rebuilt
    function stale() {
      return manifest().then(function (m) {
        return !!m.stale;
      });
    }
    return { search: search, manifest: manifest, locate: locate, stale: stale };
  }
  shared.createSearch = createSearch;
  if (typeof module === 'object' && module.exports) {
    module.exports = shared;
    return;
  }
  var instance = null;
  // one shared instance per page, made the first time something searches
  var englishInstance = null;
  shared.search = function (q) {
    var hebrew = /[\u0590-\u05FF]/.test(q) || !!transliterate(q) || !/[a-z]/i.test(q);
    if (hebrew) {
      if (!instance) instance = createSearch();
      return instance.search(q);
    }
    // english letters that are not a known hebrew-spelling word: search the english translations
    if (!englishInstance) englishInstance = createSearch('texts/search-en/', null, 'en');
    return englishInstance.search(q);
  };
  // the same words in tanach and mishnah, hebrew only
  var booksInstance = null;
  shared.searchBooks = function (q) {
    if (!booksInstance) booksInstance = createSearch(null, null, 'books');
    return booksInstance.search(q);
  };
  // link to the daf, with the phrase to highlight once it opens
  shared.href = function (hit, q) {
    return (
      'gemara.html?tractate=' +
      encodeURIComponent(hit.tractate) +
      '&daf=' +
      encodeURIComponent(hit.daf) +
      // the reader marks hebrew phrases; an english hit just opens the daf
      (hit.lang === 'en' ? '' : '&find=' + encodeURIComponent(q))
    );
  };
  root.IYUN_DAF_SEARCH = shared;
})(typeof window !== 'undefined' ? window : globalThis);
