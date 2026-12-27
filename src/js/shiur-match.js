// matches the words a recogniser heard in a shiur to the words of the text, by sound, so it works whether the recogniser wrote them in Hebrew letters or spelled them in English ones; no page access, so it runs in a worker, in the page and in tests
(function (root) {
  'use strict';
  // consonant classes: vowels and silent letters are the least reliable part of a recogniser's spelling, so they are left out
  var HEB = { ב: 'b', ג: 'g', ד: 'd', ז: 'z', ח: 'k', ט: 't', כ: 'k', ך: 'k', ל: 'l', מ: 'm', ם: 'm', נ: 'n', ן: 'n', ס: 's', פ: 'p', ף: 'p', צ: 'c', ץ: 'c', ק: 'k', ר: 'r', ש: 's', ת: 'x' };
  // how a shiur reads the common abbreviations aloud
  var SAID = {
    "ר'": 'רבי', 'א"ר': 'אמר רבי', 'ת"ר': 'תנו רבנן', 'ת"ש': 'תא שמע', 'א"ל': 'אמר ליה', 'ק"ש': 'קריאת שמע', 'ש"מ': 'שמע מינה',
    'ה"ק': 'הכי קאמר', 'ה"נ': 'הכי נמי', 'מ"ט': 'מאי טעמא', 'א"כ': 'אם כן', 'ס"ד': 'סלקא דעתך', 'ב"ש': 'בית שמאי', 'ב"ה': 'בית הלל',
    'ד"ה': 'דברי הכל', 'נ"מ': 'נפקא מינה', 'מ"מ': 'מכל מקום', 'אע"ג': 'אף על גב', 'אע"פ': 'אף על פי', 'ר"י': 'רבי יהודה', 'ר"מ': 'רבי מאיר',
    'ר"ש': 'רבי שמעון', 'קמ"ל': 'קא משמע לן', 'ב"ד': 'בית דין', 'בד"א': 'במה דברים אמורים', 'אפי\'': 'אפילו', 'אמרי\'': 'אמרינן', "וגו'": 'וגומר',
    "וכו'": 'וכולי', 'בהמ"ז': 'ברכת המזון', 'חש"ו': 'חרש שוטה וקטן', 'ע"ה': 'עם הארץ', 'י"ל': 'יש לומר', 'ק"ו': 'קל וחומר',
  };
  // everyday English carries no evidence about the text; spellings that are also Hebrew or Aramaic words (me, he, la, lo) stay
  var ENGLISH = {};
  ('a about after again all also always an and another any are aren\'t as ask asking at back be because been before being but by call called came can can\'t come comes could did didn\'t do does doesn\'t doing done don\'t down each even ever every everyone everything exactly first fine for from gave get gets give gives go goes going good got great had has have having hear heard hello here him himself his how i i\'ll i\'m if in into is isn\'t it it\'s its just keep know known last learn learning learns let let\'s like listen little long look made make makes many may maybe mean meaning means might mishnah more most much must my name need never next no none not nothing now number of off oh okay ok on one ones only or other our out over page people person place point put question read reading reads really reason right said same say saying says second see seems should show so some somebody someone something sometimes sorry speak speaking start still take talk talking tell telling than thank that that\'s the their them then there therefore there\'s these they they\'re thing things think this those three through time to told too two understand until up us use very want wants was wasn\'t way we well we\'re went were what what\'s when where which while who whole why will with without word words would wouldn\'t yeah yes you your you\'re').split(' ').forEach(function (w) { ENGLISH[w] = 1; });

  var said = Object.create(null);
  Object.keys(SAID).forEach(function (k) { said[k] = SAID[k]; });
  function clean(w) {
    return String(w).replace(/<[^>]*>/g, '').replace(/[\u0591-\u05C7]/g, '').replace(/[״”“]/g, '"').replace(/[׳’‘`]/g, "'").replace(/[.,:;?!()[\]{}]/g, '');
  }
  function hebrew(w) {
    var full = said[w], lead = '';
    if (!full && /^[ודלבכמשה]/.test(w) && said[w.slice(1)]) { full = said[w.slice(1)]; lead = w[0]; }
    if (full) return full.split(' ').map(function (x, i) { return hebrew(i ? x : lead + x); }).join('');
    var out = '';
    for (var i = 0; i < w.length; i++) out += w[i] === 'ו' ? (i ? '' : 'v') : HEB[w[i]] || '';
    return out;
  }
  function latin(w) {
    w = w.toLowerCase();
    if (ENGLISH[w.replace(/[^a-z']/g, '')]) return '';
    return w.replace(/[^a-z]/g, '').replace(/tch|kh|ch|ck/g, 'k').replace(/sch|sh/g, 's').replace(/tz|ts|zz/g, 'C').replace(/th/g, 'X').replace(/ph|f/g, 'p')
      .replace(/c(?=[eiy])/g, 's').replace(/[cqx]/g, 'k').replace(/j/g, 'g').replace(/[aeiouyhw]/g, '').toLowerCase().replace(/(.)\1+/g, '$1');
  }
  function phones(word) {
    var w = clean(word);
    return /[\u05D0-\u05EA]/.test(w) ? hebrew(w) : latin(w);
  }
  var NEAR = { dt: 0.6, tx: 1, sx: 0.8, dx: 0.5, cs: 0.7, ct: 0.3, cz: 0.5, sz: 0.6, gk: 0.4, bp: 0.5, bv: 0.9, pv: 0.4, mn: 0.3, bm: 0.1 };
  var LETTERS = 'bgdzktlmnspcrxv';
  function like(a, b) { return a === b ? 1 : NEAR[a < b ? a + b : b + a] || -1; }

  function stream(words) {
    var p = [], w = [];
    words.forEach(function (x, i) { var s = phones(x); for (var k = 0; k < s.length; k++) { p.push(s[k]); w.push(i); } });
    return { p: p, w: w };
  }
  // one pass over a stretch of the recording: at each moment the teacher is either away from the text (idle) or reading somewhere in it; starting to read at phone j costs cost(i, j)
  function pass(A, lo, hi, T, cost, o) {
    var n = hi - lo, m = T.p.length, i, j;
    var prev = new Float32Array(m).fill(-1e9), cur = new Float32Array(m), idle = 0;
    var back = new Uint8Array(n * m), left = new Int32Array(n + 1).fill(-1), table = {};
    for (i = 0; i < LETTERS.length; i++) {
      table[LETTERS[i]] = new Float32Array(m);
      for (j = 0; j < m; j++) table[LETTERS[i]][j] = like(LETTERS[i], T.p[j]);
    }
    for (i = 0; i < n; i++) {
      var s = table[A.p[lo + i]], best = idle, at = -1, was = idle, row = i * m;
      for (j = 0; j < m; j++) {
        var v = was - cost(lo + i, j) + s[j], b = 1;
        if (j && prev[j - 1] + s[j] > v) { v = prev[j - 1] + s[j]; b = 2; }
        if (prev[j] - o.gap > v) { v = prev[j] - o.gap; b = 3; }
        if (j && cur[j - 1] - o.gap > v) { v = cur[j - 1] - o.gap; b = 4; }
        cur[j] = v;
        back[row + j] = b;
        if (v - o.exit > best) { best = v - o.exit; at = j; }
      }
      idle = best;
      left[i + 1] = at;
      var t = prev; prev = cur; cur = t;
    }
    var runs = [], run = null;
    i = n; j = -1;
    while (i > 0) {
      if (j < 0) { if (left[i] < 0) { i--; continue; } j = left[i]; run = []; }
      b = back[(i - 1) * m + j];
      if (b === 1 || b === 2) {
        run.push([lo + i - 1, j, like(A.p[lo + i - 1], T.p[j])]);
        i--;
        if (b === 1) { runs.push(run.reverse()); j = -1; } else j--;
      } else if (b === 3) i--; else j--;
    }
    return runs.reverse();
  }
  function weigh(run) {
    var a = run[run.length - 1][0] - run[0][0] + 1, b = run[run.length - 1][1] - run[0][1] + 1, hit = 0;
    run.forEach(function (x) { hit += x[2]; });
    return { hit: hit, share: hit / Math.max(a, b) };
  }
  // long recordings go in stretches, so memory follows the stretch and not the whole shiur; a stretch ends at the longest pause near its limit
  function stretches(A, heard, size) {
    var out = [], lo = 0, n = A.p.length;
    while (n - lo > size) {
      var cut = lo + size, best = -1;
      for (var i = lo + (size >> 1); i < lo + size; i++) {
        var gap = A.w[i] === A.w[i - 1] ? -1 : heard[A.w[i]].start - heard[A.w[i - 1]].end;
        if (gap > best) { best = gap; cut = i; }
      }
      out.push([lo, cut]);
      lo = cut;
    }
    if (n > lo) out.push([lo, n]);
    return out;
  }

  // heard: [{word, start, end}], text: [word]; gives back the moments a word of the text was read: [{w, start, end, sure}]
  function align(heard, text, options) {
    var o = Object.assign({ gap: 1.2, exit: 2, first: 6, second: 3.5, keep: 10, share: 0.6, size: 3500, progress: null }, options);
    var A = stream(heard.map(function (x) { return x.word; })), T = stream(text), parts = stretches(A, heard, o.size), done = 0;
    if (!A.p.length || !T.p.length) return { words: [], runs: [] };
    function sweep(cost) {
      var all = [];
      parts.forEach(function (s) {
        all = all.concat(pass(A, s[0], s[1], T, cost, o));
        if (o.progress) o.progress(++done / (parts.length * 2));
      });
      return all;
    }
    // first pass: anywhere in the text, keeping only strong evidence
    var strong = sweep(function () { return o.first; }).map(function (r) { return { r: r, k: weigh(r) }; }).filter(function (x) { return x.k.hit >= o.keep + 1 && x.k.share >= o.share; });
    // a shiur mostly moves forward, so the heaviest forward chain gives the expected place at each moment
    var end = -1;
    strong.forEach(function (x, k) {
      x.best = x.k.hit; x.from = -1;
      for (var q = 0; q < k; q++) {
        var y = strong[q], jump = x.r[0][1] - y.r[y.r.length - 1][1];
        if (jump < -(x.r.length + 15)) continue;
        var v = y.best + x.k.hit - Math.min(12, Math.max(0, jump - 80) / 40);
        if (v > x.best) { x.best = v; x.from = q; }
      }
      if (end < 0 || x.best > strong[end].best) end = k;
    });
    if (end < 0) return { words: [], runs: [] };
    var pts = [];
    for (var k = end; k >= 0; k = strong[k].from) { var r = strong[k].r; pts.push(r[r.length - 1], r[0]); }
    pts.reverse();
    var expect = new Float32Array(A.p.length), q = 0;
    for (var i = 0; i < expect.length; i++) {
      while (q + 1 < pts.length && pts[q + 1][0] <= i) q++;
      var a = pts[q], b = pts[q + 1];
      expect[i] = i <= a[0] || !b ? a[1] : a[1] + ((b[1] - a[1]) * (i - a[0])) / Math.max(1, b[0] - a[0]);
    }
    // second pass: near the expected place a short quotation is enough, far from it much more is needed
    var runs = sweep(function (i, j) { var d = Math.abs(j - expect[i]); return o.second + (d < 70 ? d / 70 : 1 + Math.min(9, (d - 70) / 40)); })
      .map(function (r) { return { r: r, k: weigh(r) }; })
      .filter(function (x) { var d = Math.abs(x.r[0][1] - expect[x.r[0][0]]); return x.k.share >= o.share && x.k.hit >= (d < 120 ? o.keep - 2.5 : o.keep + 4); });
    var words = [], shape = [];
    runs.forEach(function (x) {
      var by = {}, order = [];
      x.r.forEach(function (c) {
        var w = T.w[c[1]];
        if (!by[w]) { by[w] = { hit: 0, a: [] }; order.push(w); }
        by[w].hit += Math.max(0, c[2]);
        by[w].a.push(A.w[c[0]]);
      });
      order.forEach(function (w) {
        var sure = by[w].hit / phones(text[w]).length;
        if (sure < 0.5) return;
        var h = by[w].a.map(function (n) { return heard[n]; });
        words.push({ w: w, start: h[0].start, end: h[h.length - 1].end, sure: Math.round(sure * 100) / 100, run: shape.length });
      });
      shape.push({ start: heard[A.w[x.r[0][0]]].start, end: heard[A.w[x.r[x.r.length - 1][0]]].end, from: T.w[x.r[0][1]], to: T.w[x.r[x.r.length - 1][1]], hit: x.k.hit, share: x.k.share });
    });
    return { words: words, runs: shape };
  }

  // what plays when: every matched word with its time, the words between two matched ones filled in evenly, the learner's own corrections winning over the automatic match
  function timeline(result, heard, own) {
    var fixes = (own && own.fixes) || [], runs = result.runs.map(function () { return []; });
    result.words.forEach(function (x) { runs[x.run].push({ t: x.start, w: x.w }); });
    fixes.forEach(function (f) {
      runs = runs.filter(function (r) {
        if (!r.length || f.t < r[0].t - 1 || f.t > r[r.length - 1].t + 3) return true;
        var near = r.reduce(function (a, b) { return Math.abs(b.w - f.w) < Math.abs(a.w - f.w) ? b : a; });
        if (Math.abs(near.w - f.w) > 3 || Math.abs(near.t - f.t) > 12) return false; // the match was at the wrong place
        var by = f.t - near.t;
        r.forEach(function (x) { x.t += by; }); // right place, a little early or late
        return true;
      });
    });
    var out = [];
    runs.forEach(function (r, n) {
      r.sort(function (a, b) { return a.t - b.t || a.w - b.w; });
      r.forEach(function (x, i) {
        out.push({ t: x.t, w: x.w, line: n });
        var y = r[i + 1];
        if (y && y.w - x.w > 1 && y.w - x.w <= 12) for (var k = 1; k < y.w - x.w; k++) out.push({ t: x.t + ((y.t - x.t) * k) / (y.w - x.w), w: x.w + k, line: n });
      });
    });
    fixes.forEach(function (f, i) { out.push({ t: f.t, w: f.w, line: 'f' + i }); });
    return out.sort(function (a, b) { return a.t - b.t || a.w - b.w; });
  }
  // stretches with nobody speaking words: silence, shuffling, a truck outside; a little is left on each side so speech is not clipped
  function pauses(heard, duration, own, shortest) {
    var out = [], last = 0, pad = 0.35;
    shortest = shortest || 2;
    heard.concat(duration ? [{ start: duration, end: duration }] : []).forEach(function (x) {
      if (x.start - last >= shortest) out.push({ from: last ? last + pad : 0, to: x.start === duration ? duration : x.start - pad, kind: 'pause' });
      last = Math.max(last, x.end);
    });
    var keep = (own && own.keeps) || [];
    out = out.filter(function (s) { return !keep.some(function (k) { return k.from < s.to && k.to > s.from; }); });
    return out.concat(((own && own.skips) || []).map(function (s) { return { from: s.from, to: s.to, kind: 'own' }; })).sort(function (a, b) { return a.from - b.from; });
  }

  // is the teacher still on the text, or on something else? Words of the text, of its English translation and of learning in general speak for the text; the words of everyday life speak against it. A word in none of these lists says nothing: it is usually Hebrew that the recogniser spelled badly
  var LEARNING = {}, FILLER = {}, EVERYDAY = {};
  ('gemara gemora mishna mishnah mishnayos mishnayot rashi tosafos tosafot tosfos rabbi rebbi rabi rebi rav rava raba rabba rabbah abaye rabbanan rabanan halacha halakha halachah braita braisa breita baraita brayta beraita yotzei yatza yotse yose lechatchila khatahila khatahilah bedieved diavad kasha kashya kushya teretz tirutz shita shitah machlokes machloket makhloket sugya suga din dinim mutar assur asur chayav patur mitzva mitzvah mitzvot mitzvos pasuk passuk pesukim verse torah deoraita deoraisa derabbanan rabbinic biblical bracha brachos beracha daf amud perek masechta masekhet masechet tanna tana tannaim amora amoraim svara sevara pshat peshat author opinion opinions hold holds according argue argues argument proof prove derive derives difference specifically exempt obligated permitted forbidden allowed valid invalid refers teaches taught quotes statement contradiction explains explanation answers questions ' +
    // as they are said in class, in the spellings recognisers use
    'brocha brochah brochos brochas brachah brachot bruchah bruchas blessing blessings bless benching bentching bench birkas birkat birchas hamazon hazan haaretz tefila tefillah tefilla tfila tfilah tefilos daven davening davened shacharis mincha maariv amidah esrei shema kriyas krias kiddush havdalah ' +
    'shabbos shabbat yom tov pesach sukkos shavuos chanukah purim chometz matzah sukkah lulav esrog shofar tefillin tzitzis mezuzah kosher treif shechita korban korbanos kohen levi mizbeach mikdash miktash mishkan temple altar sacrifice sacrifices offering ' +
    'hashem god almighty creator jewish jews nation holy holiness kedusha kedushah tahara tamei tahor tuma mikvah teshuva tzedakah chesed emunah bitachon moshiach mashiach geulah galus chorban churban ' +
    'moshe yehoshua joshua moses avraham yitzchak yaakov yosef aharon dovid david shlomo solomon shmuel eliyahu yerushalayim jerusalem yisroel yisrael rabbis chachamim chazal sages tzaddik tzadikim ' +
    'nusach minhag nusrach mesorah source sources derabanan deoraysa daraisa rabanan aramaic translate translation established established instituted decree gezeira takana takanah obligation fulfill fulfilled fulfills chiyuv chiuv').split(' ').forEach(function (w) { LEARNING[stem(w)] = 1; });
  ('that with from have they what when where which there then than them your will would could should about into over also only just like very some more most much many such each other were been being does going gonna want come came goes went make made know take takes took give gave tell told thing things something anything nothing everything right well really even still again back look looks see seen think thought someone somebody anybody everybody everyone their these those first last next before after between both same different times time good needs able today called call always actually basically already either neither yourself myself whose cannot did for and but are was its him his she her off three four five why anyway alright whatever exactly inside').split(' ').forEach(function (w) { FILLER[stem(w)] = 1; });
  ('wife husband kid kids son daughter brother sister cousin uncle aunt nephew niece mother father mom dad parents grandfather grandmother zeide zaidy bubby baby family friend friends neighbor neighbors boss guy guys lady boy boys girl girls folks visitor crowd ' +
    'car cars truck bus van taxi train plane airport flight ticket road highway parkway street avenue bridge tunnel traffic parking park parked lane lanes drive drove driving driver ride gas garage accident police cop ambulance hospital doctor nurse medicine sick surgery ' +
    'phone phones cell text texted email internet computer website video camera picture pictures app online google movie movies music song songs radio television news newspaper magazine ' +
    'money dollar dollars bucks price cheap expensive buy bought buying sell sells selling sold store stores shop shopping mall business businessman company job office work worked working meeting customer bank check credit card tax taxes rent mortgage lawyer million billion thousand hundred ' +
    'lunch dinner supper breakfast food eat ate eating pizza sushi coffee tea soda cake chicken steak soup potato kugel cholent restaurant kitchen cook cooked cooking hungry bottle cup plate ' +
    'wedding chasunah engagement engaged mazal mazel vort kallah chosson bar party hall band dance dancing invited invite guest guests camp trip vacation hotel beach pool swim swimming bathing suit bungalow summer winter spring snow rain raining weather cold hot ' +
    'game games ball baseball basketball football team teams score yankees mets player players played playing play win won lost lose stadium race ' +
    'president election vote government congress politics politician war army soldier soldiers america american brooklyn jersey york lakewood monsey miami florida california europe poland russia london ' +
    'story stories joke jokes funny laugh laughed laughing cried crying tears remember remembered happened yesterday tomorrow tonight morning afternoon evening week weekend month year years ago hour hours minute minutes o\'clock monday tuesday wednesday thursday sunday ' +
    'door window table chair chairs bench furniture room floor roof wall light lights apartment building upstairs downstairs basement yard fire broke broken fix fixed repair school teacher class college test homework bus bag bags box shoes shirt jacket hat pants clothes dress ' +
    'called calls calling told asked walked walking walk ran running run sat sitting stood standing sleep sleeping slept woke wake tired waiting waited wait stuck left leave leaving arrived packing pack packed travel travels traveled opportunity crazy amazing terrible wonderful beautiful nice wow anyway anybody ' +
    'dog dogs cat fish bird tree trees garden flowers boat ship ocean mountain city town village country neighborhood ' +
    'computers screen type typed typing programming program software chatbot robot battery charger wifi password machine machines technology device laptop message messages whatsapp facebook youtube podcast recording microphone speaker ' +
    'teenager teenagers child children baby babies toddler diaper stroller bed bedtime therapist therapy psychologist advice attention behavior discipline homework playground toy toys bicycle bike ice cream candy ' +
    'pressure cholesterol pill pills sugar salt diet weight pounds exercise gym lake miles mile younger pain knee elbow shoulder headache flu virus covid vaccine dentist teeth glasses emergency diabetes cancer treatment ' +
    'inning ninth bottom fence bleachers coach season championship super bowl basket soccer tennis golf hockey bat fans tickets ' +
    'announcement building fund boiler sponsor sponsored kiddush coat umbrella afterwards chicago boston cleveland detroit baltimore philadelphia texas canada toronto montreal mexico australia england germany russia ukraine china iran egypt ' +
    'born died passed funeral shiva levaya hespaim cemetery birthday anniversary bar-mitzvah bris graduation retired retirement pension insurance lawsuit court contract contractor plumber electrician painter carpenter mechanic salesman landlord tenant ' +
    'factory warehouse customers profit loss market stocks stock invest investment investor bitcoin loan budget salary raise economy inflation charity donation donor donated campaign raffle ' +
    'mayor governor senator congressman trump biden democrats republicans protest protests riot terrorist terrorists attack rocket rockets hostages hostage bomb army base tank border shelter siren ' +
    'suitcase luggage passport security airline pilot landed gps map exit toll bumper tire tires engine brakes speeding insurance motorcycle subway elevator escalator ladder ' +
    'refrigerator freezer oven microwave dishwasher laundry washing vacuum couch sofa mattress blanket pillow carpet paint painted hammer screwdriver leak flood flooded roof mold mice ' +
    'barbecue hot dog hamburger fries burger salad noodles rice cheese milk eggs herring pickles ketchup mustard chocolate cookies cookie whiskey beer scotch bakery grocery supermarket ' +
    'university professor scientist science experiment planet space moon astronaut dinosaur medicine research study statistics percent average ' +
    'grade grades graded graduate semester quiz quizzes exam exams math algebra english essay recess detention principal dean attendance college colleges excuses email emails emailed tab tabs laptop screenshot scroll locker bathroom hallway cafeteria ' +
    'nervous scared angry upset screaming yelling yelled fun boring exciting excited embarrassed surprised shocked proud lonely depressed anxiety stress stressed relax relaxing ' +
    'million forty fifty sixty seventy eighty ninety fifteen eighteen nineteen hello goodbye sir madam mister').split(' ').forEach(function (w) { EVERYDAY[stem(w)] = 1; });
  function stem(w) { return String(w).toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z]/g, '').replace(/(ing|ed|es|s)$/, ''); }
  // was a word of the text being read between a and b, or within `near` seconds of it? A run of the match is too wide for this: when the teacher goes on just where they stopped, everything said in between is inside the run
  function reading(words, near) {
    var w = words.slice().sort(function (a, b) { return a.start - b.start; });
    return function (a, b) {
      var lo = 0, hi = w.length;
      while (lo < hi) { var m = (lo + hi) >> 1; if (w[m].end < a - near) lo = m + 1; else hi = m; }
      return lo < w.length && w[lo].start <= b + near;
    };
  }
  // heard and text as in align, result from it; english: the translation of the same stretch, may be empty; as lines, or by amud as [{from: the text word the amud starts at, lines}], and then only the amudim that were learned and the one on each side of them are looked at, or a wide choice would make everyday words belong to the text. Gives [{from, to, kind: 'aside', words: how it begins}]. Only English is looked at, and a Torah digression in the words of learning is not told apart from the text
  function asides(heard, text, result, english, options) {
    var o = Object.assign({ off: 1, turn: 4, shortest: 15 }, options), n = heard.length, i;
    if (!result.runs.length || n < 20) return [];
    if (english && english.length && english[0].lines) {
      var last = english.length - 1, amud = function (w) { var k = 0; while (k < last && english[k + 1].from <= w) k++; return k; };
      var lo = Math.max(0, amud(Math.min.apply(null, result.runs.map(function (r) { return r.from; }))) - 1);
      var hi = Math.min(last, amud(Math.max.apply(null, result.runs.map(function (r) { return r.to; }))) + 1);
      text = text.slice(english[lo].from, hi < last ? english[hi + 1].from : text.length);
      english = english.slice(lo, hi + 1).reduce(function (all, a) { return all.concat(a.lines); }, []);
    }
    var topic = {}, sound = {}, read = reading(result.words, 1.2);
    (english || []).forEach(function (line) { String(line).replace(/<[^>]*>/g, ' ').split(/[^A-Za-z]+/).forEach(function (w) { var s = stem(w); if (s.length > 3 && !FILLER[s]) topic[s] = 1; }); });
    text.forEach(function (w) { var p = phones(w); if (p.length >= 3) sound[p] = 1; });
    var weight = heard.map(function (x) {
      if (read(x.start, x.end)) return 1.5;
      if (/[^\x00-\x7f]/.test(x.word)) return sound[phones(x.word)] ? 1 : 0;
      var raw = x.word.toLowerCase().replace(/[^a-z]/g, ''), s = stem(raw), p = phones(x.word);
      if (LEARNING[s]) return 1;
      if (topic[s]) return EVERYDAY[s] ? 0 : 0.5;
      if (EVERYDAY[s]) return -o.off;
      return raw.length < 3 || FILLER[s] || ENGLISH[raw] || !sound[p] ? 0 : 1;
    });
    // the best way to divide the shiur into on and off the text, a change of state costing o.turn
    var on = 0, off = -o.turn, from = [], state, end, out = [];
    for (i = 0; i < n; i++) {
      var a = off - o.turn > on, b = on - o.turn > off;
      from.push([a, b]);
      var next = (a ? off - o.turn : on) + weight[i];
      off = (b ? on - o.turn : off) - weight[i];
      on = next;
    }
    state = off > on ? 1 : 0; end = n - 1;
    for (i = n - 1; i >= 0; i--) {
      if (!from[i][state] && i) continue;
      if (state) out.push([i, end]);
      state = 1 - state; end = i - 1;
    }
    return out.reverse().map(function (x) {
      // the words that say nothing belong to what was being explained, so the part begins and ends near the first and the last word that speaks against the text
      var a = x[0], b = x[1];
      while (a < b && weight[a] >= 0) a++;
      while (b > a && weight[b] >= 0) b--;
      x = [Math.max(x[0], a - 4), Math.min(x[1], b + 4)];
      return { from: heard[x[0]].start, to: heard[x[1]].end, kind: 'aside', words: heard.slice(x[0], Math.min(x[1] + 1, x[0] + 14)).map(function (h) { return h.word; }).join(' ') };
    }).filter(function (x) { return x.to - x.from >= o.shortest; });
  }

  // works from outside the page that the teacher names; [name, how it is heard, what may not follow it]
  var SOURCES = [
    ['Rambam', /^(rambam|maimonides|הרמבם|רמבם)$/], ['Ramban', /^(ramban|nachmanides|הרמבן|רמבן)$/], ['Rashba', /^(rashba|הרשבא|רשבא)$/], ['Ritva', /^(ritva|הריטבא|ריטבא)$/], ['Meiri', /^(meiri|המאירי|מאירי)$/], ['Rosh', /^(rosh|הראש)$/, /^(yeshiv|has|chod|kod|khod|hod|ha$|kol|pin|ישיב|השנה|חודש)/],
    ['Maharsha', /^(maharsha|המהרשא|מהרשא)$/], ['Maharal', /^(maharal|המהרל|מהרל)$/], ['Mishnah Berurah', /^(brura|berura|ברורה)h?$/], ['Shulchan Aruch', /^(shulchan|shulkhan|shulhan|שולחן)$/], ['Zohar', /^(zohar|הזוהר|זוהר)$/], ['Midrash', /^(midrash|medrash|המדרש|מדרש)$/], ['Chazon Ish', /^(chazon|חזון)$/, /^(?!ish|איש)/], ['Chofetz Chaim', /^(chofetz|chafetz|hafetz|חפץ)$/, /^(?!ch?a|hai|kha|חיים)/],
  ];
  function mentions(heard) {
    var out = [], last = {};
    function plain(x) { return x ? String(x.word).toLowerCase().replace(/[^a-z\u05D0-\u05EA]/g, '') : ''; }
    heard.forEach(function (x, i) {
      var w = plain(x), next = plain(heard[i + 1]);
      if (w.length > 3) SOURCES.forEach(function (s) {
        if (!s[1].test(w) || (s[2] && (!next || s[2].test(next)))) return;
        if (last[s[0]] === undefined || x.start - last[s[0]] > 120) out.push({ t: x.start, name: s[0] });
        last[s[0]] = x.start;
      });
    });
    return out;
  }
  // who speaks at each second, from a transcript that names its speakers: the same shape shiur-voices.js gives
  function speakers(heard) {
    if (!heard.some(function (x) { return x.who !== undefined; })) return null;
    var time = Object.create(null), first = Object.create(null), each = [];
    heard.forEach(function (x) {
      if (x.who === undefined) return;
      time[x.who] = (time[x.who] || 0) + x.end - x.start;
      (first[x.who] = first[x.who] || []).push(Math.floor(x.start));
    });
    var order = Object.keys(time).sort(function (a, b) { return time[b] - time[a]; }), number = Object.create(null);
    order.forEach(function (k, i) { number[k] = i; });
    heard.forEach(function (x) { for (var s = Math.floor(x.start); s <= Math.floor(x.end); s++) if (each[s] == null || s === Math.floor(x.start)) each[s] = x.who === undefined ? -1 : number[x.who]; });
    for (var i = 0; i < each.length; i++) if (each[i] === undefined) each[i] = null;
    return { voices: order.map(function (k) { return { seconds: Math.round(time[k]), at: [first[k][0]], name: /^(speaker[\s_]*)?\d+$/i.test(k) ? '' : k }; }), each: each };
  }
  // the stretches where somebody other than the voices to keep is speaking. A moment when the text itself is being read is never one of them
  function others(voices, keep, words) {
    var read = reading(words, 0), out = [], each = voices.each, now = null;
    each.forEach(function (w, i) {
      if (w === null) return;
      // A voice the model cannot assign is not evidence of somebody else speaking.
      // A skipped interval must never span an uncertain second.
      if (!Number.isInteger(w) || w < 0 || w >= voices.voices.length) { now = null; return; }
      var away = keep.indexOf(w) < 0 && !read(i + 0.2, i + 0.8);
      if (!away) { now = null; return; }
      if (now && i - now.to <= 2) now.to = i + 1; else out.push((now = { from: i, to: i + 1, kind: 'voice' }));
    });
    return out.filter(function (x) { return x.to - x.from >= 2; });
  }
  // everything in the recording that is not the teacher on the text, each part with `skip` saying if it is passed over. skip: {pause, voice, aside} are the learner's switches; own.keeps and own.skips are their choices about single parts and win over the switches
  function parts(rec, duration, skip) {
    var own = rec.own || {}, list = pauses(rec.heard, duration, { skips: own.skips, keeps: [] });
    list = list.concat(rec.voices ? others(rec.voices, rec.keepVoices || [0], rec.result.words) : [], rec.asides || []);
    return list.map(function (x) {
      var p = Object.assign({}, x);
      p.skip = p.kind === 'own' || (!!skip[p.kind] && !(own.keeps || []).some(function (k) { return (!k.kind || k.kind === p.kind) && k.from < p.to && k.to > p.from; }));
      return p;
    }).sort(function (a, b) { return a.from - b.from; });
  }

  function spread(textLine, from, to) {
    var w = String(textLine).replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean), size = w.join('').length || 1, at = from;
    return w.map(function (x) { var d = ((to - from) * x.length) / size, r = { word: x, start: at, end: at + d }; at += d; return r; });
  }
  function clock(s) { return s.replace(',', '.').split(':').reduce(function (a, b) { return a * 60 + Number(b); }, 0); }
  // a transcript with times from any program: SRT, WebVTT, or the JSON the Whisper family writes
  function readTranscript(raw) {
    var out = [], d = null;
    try { d = JSON.parse(raw); } catch (e) {}
    function named(x, who) { if (who != null && typeof who !== 'object' && String(who).trim()) x.who = String(who).trim().slice(0, 60); return x; }
    var channel = d && d.results && d.results.channels && d.results.channels[0], best = channel && channel.alternatives && channel.alternatives[0];
    if (best && Array.isArray(best.words)) d = best; // the shape Deepgram writes
    function add(x, who) {
      if (Array.isArray(x)) x = { word: x[0], start: x[1], end: x[2] };
      var a = Number(x.start), b = Number(x.end), w = String(x.word == null ? x.text || '' : x.word).trim();
      if (w && isFinite(a) && a >= 0) out.push(named({ word: w, start: a, end: isFinite(b) && b >= a ? b : a + 0.3 }, x.speaker == null ? who : x.speaker));
    }
    if (d && typeof d === 'object') {
      if (Array.isArray(d.words)) d.words.forEach(function (w) { add(w); });
      else (Array.isArray(d) ? d : d.segments || []).forEach(function (s) {
        if (s && Array.isArray(s.words) && s.words.length) s.words.forEach(function (w) { add(w, s.speaker); });
        else if (s && s.text != null && isFinite(s.start) && isFinite(s.end)) out = out.concat(spread(s.text, Number(s.start), Number(s.end)).map(function (x) { return named(x, s.speaker); }));
        else if (s) add(s);
      });
    } else {
      String(raw).replace(/\r/g, '').split(/\n\s*\n/).forEach(function (b) {
        var m = /((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+)[^\n]*\n([\s\S]*)/.exec(b);
        if (!m) return;
        var v = /^\s*<v(?:\.[^\s>]*)?\s+([^>]+)>/.exec(m[3]);
        out = out.concat(spread(m[3], clock(m[1]), clock(m[2])).map(function (x) { return named(x, v && v[1]); }));
      });
    }
    return out.sort(function (a, b) { return a.start - b.start; });
  }

  var api = { align: align, phones: phones, timeline: timeline, pauses: pauses, asides: asides, mentions: mentions, speakers: speakers, parts: parts, readTranscript: readTranscript };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_SHIUR_MATCH = api;
  // the same file is the worker: one job in, progress and one answer out
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope)
    root.onmessage = function (e) {
      try {
        var r = align(e.data.heard, e.data.text, { progress: function (p) { root.postMessage({ progress: p }); } });
        root.postMessage({ done: r, asides: asides(e.data.heard, e.data.text, r, e.data.english) });
      } catch (x) { root.postMessage({ error: String((x && x.message) || x) }); }
    };
})(typeof self !== 'undefined' ? self : this);
