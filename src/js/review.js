// review progress for the shakla v'tarya drafts + the review queue + checking one daf, reads annotations/index.json (scripts/build-annotation-index.mjs makes it) and shows a bar per tractate with its dapim, states: reviewed = a named person signed it off, a = ai checked and agrees (still needs a person), i = ai flagged problems, d = plain draft, m = not drafted, nothing on this page marks a daf reviewed, it only downloads files that the maintainers apply with scripts, same as before
(function () {
  'use strict';
  var $ = function (id) {
    return document.getElementById(id);
  };
  var CAT_LABEL = {
    statement: 'Statement',
    proof: 'Proof',
    attack: 'Attack',
    defense: 'Defense',
    question: 'Question',
    answer: 'Answer',
  };
  var STATE_LABEL = {
    r: 'reviewed by a person',
    a: 'AI-checked, waiting on a person',
    i: 'AI flagged problems',
    d: 'draft: needs review',
    m: 'not yet drafted',
  };
  var index = null,
    state = {}; // state = the AI checks that still apply, from annotations/review-state.json

  // draws a stacked bar, decorative bars are hidden from assistive tech, b/c the text next to them gives the numbers
  function bar(parts, decor) {
    var total =
      parts.reduce(function (n, p) {
        return n + p[1];
      }, 0) || 1; // the || 1 keeps an empty tractate from dividing by zero
    var b = document.createElement('div');
    b.className = 'review-bar';
    if (decor) b.setAttribute('aria-hidden', 'true');
    else b.setAttribute('role', 'img');
    parts.forEach(function (part) {
      var i = document.createElement('i');
      i.className = part[0];
      i.style.width = (part[1] / total) * 100 + '%';
      b.append(i);
    });
    return b;
  }
  // draft in the index counts the ai checked ones too so take them back out for the bar
  function partsOf(o) {
    return [
      ['r', o.reviewed],
      ['a', o.aiChecked || 0],
      ['i', o.aiFlagged || 0],
      ['d', o.draft - (o.aiChecked || 0) - (o.aiFlagged || 0)],
      ['m', o.missing],
    ];
  }
  // shares under 1% get one decimal place, so a small but non-zero share does not show as 0%
  function pct(n, t) {
    return t ? ((n / t) * 100).toFixed(n / t < 0.01 && n ? 1 : 0) + '%' : '0%';
  }
  function fetchJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw Error(r.status);
      return r.json();
    });
  }
  // drafts are not in the public site, a preview build still has the file, otherwise the server hands it only to accounts on the reviewer list
  function loadDraft(slug) {
    return fetchJson('annotations/' + slug + '.json').catch(function () {
      return fetch('/api/review/drafts/' + encodeURIComponent(slug) + '.json', {
        credentials: 'same-origin',
        cache: 'no-store',
      }).then(function (r) {
        if (r.status === 401) throw Error('Sign in with a reviewer account to load drafts.');
        if (r.status === 403)
          throw Error('This account is not on the reviewer list yet. Ask the maintainers to add it.');
        if (!r.ok) throw Error('No draft for this daf.');
        return r.json();
      });
    });
  }
  // looking at the progress is open to everyone; checking a daf and signing it off needs an account
  var signedIn = new Promise(function (resolve) {
    var C = window.IYUN_CLOUD;
    if (!C || !C.ready) return resolve(null);
    C.ready.then(function (c) {
      resolve(c && c.available && c.user ? c.user : null);
    }, function () {
      resolve(null);
    });
  });
  signedIn.then(function (user) {
    document.body.dataset.reviewer = user ? 'in' : 'out';
    $('reviewGate').hidden = !!user;
    if (user) {
      ['soName', 'drName2'].forEach(function (id) {
        if ($(id) && !$(id).value) $(id).value = user.name || '';
      });
    }
  });
  Promise.all([
    fetchJson('annotations/index.json'),
    fetchJson('annotations/review-state.json').catch(function () {
      return {};
    }),
  ])
    .then(function (res) {
      index = res[0];
      state = res[1] || {};
      showOverall(index.total);
      showQueue();
      showTractates(index.tractates);
      // checking a daf is for signed-in people only
      signedIn.then(function (user) {
        if (user) openFromUrl();
        else askToSignIn();
      });
    })
    .catch(function () {
      $('overallText').textContent =
        'Progress is not available right now (annotations/index.json could not be loaded).';
    });

  function showOverall(total) {
    var all = total.reviewed + total.draft + total.missing;
    var ob = $('overallBar');
    ob.replaceChildren(...bar(partsOf(total)).children);
    ob.setAttribute(
      'aria-label',
      'Reviewed by a person ' +
        total.reviewed +
        ', AI-checked ' +
        (total.aiChecked || 0) +
        ', AI flagged ' +
        (total.aiFlagged || 0) +
        ', other drafts ' +
        (total.draft - (total.aiChecked || 0) - (total.aiFlagged || 0)) +
        ', not yet drafted ' +
        total.missing
    );
    $('overallText').textContent =
      total.reviewed +
      ' reviewed by a person (' +
      pct(total.reviewed, all) +
      '), ' +
      total.draft +
      ' machine-assisted drafts awaiting review (' +
      pct(total.draft, all) +
      '; ' +
      (total.aiChecked || 0) +
      ' of them AI-checked, ' +
      (total.aiFlagged || 0) +
      ' with problems flagged by an AI), ' +
      total.missing +
      ' not yet drafted, out of ' +
      all +
      ' amudim (sides of a page) in the Bavli.';
  }

  // the queue: the first queueSize entries, then a button for the rest
  var shown = 0;
  function showQueue() {
    var q = index.queue || [],
      step = index.queueSize || 50;
    function more() {
      var list = $('queueList');
      q.slice(shown, shown + step).forEach(function (e) {
        var li = document.createElement('li');
        var a = document.createElement('a');
        a.href = 'review.html?tractate=' + encodeURIComponent(e[0]) + '&daf=' + e[1] + '#dr-h';
        a.textContent = e[0] + ' ' + e[1];
        var c = document.createElement('span');
        c.className = 'chip ' + (e[2] === 'a' ? 'aichecked' : e[2] === 'i' ? 'aiflagged' : 'draft');
        c.textContent = STATE_LABEL[e[2]];
        li.append(a, c);
        list.append(li);
      });
      shown = Math.min(q.length, shown + step);
      $('queueMore').hidden = shown >= q.length;
    }
    if (!q.length) {
      $('queueList').textContent = 'Nothing in the queue.';
      return;
    }
    $('queueMore').addEventListener('click', more);
    more();
  }

  function showTractates(tractates) {
    var list = $('tractates');
    tractates.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-expanded', 'false');
      var s = document.createElement('strong');
      s.textContent = t.name;
      var small = document.createElement('span');
      small.className = 'small';
      small.textContent =
        t.reviewed +
        ' reviewed · ' +
        (t.aiChecked || 0) +
        ' AI-checked · ' +
        t.draft +
        ' draft · ' +
        t.missing +
        ' not drafted';
      b.append(s, bar(partsOf(t), true), small);
      b.onclick = function () {
        list.querySelectorAll('button').forEach(function (x) {
          x.setAttribute('aria-expanded', 'false');
        });
        b.setAttribute('aria-expanded', 'true');
        showDapim(t);
      };
      list.append(b);
    });
  }
  // lists the dapim of one tractate and preselects it in the sign-off form
  function showDapim(t) {
    var box = $('dafList');
    box.hidden = false;
    box.replaceChildren();
    var h = document.createElement('h3');
    h.textContent = t.name;
    box.append(h);
    t.dapim.split(' ').forEach(function (entry) {
      var wrap = document.createElement('span');
      wrap.className = 'dr-pair';
      wrap.append(dafLink(t.name, entry), reviewLink(t.name, entry));
      box.append(wrap);
    });
    $('soTractate').value = t.name;
    box.scrollIntoView({ block: 'nearest' });
  }
  // an entry looks like "2a:r", where the letter after the colon is the review status
  function dafLink(tractate, entry) {
    var parts = entry.split(':'),
      a = document.createElement('a');
    a.className = parts[1];
    a.href = 'gemara.html?tractate=' + encodeURIComponent(tractate) + '&daf=' + parts[0];
    a.textContent = parts[0];
    a.title = STATE_LABEL[parts[1]] || '';
    return a;
  }
  // small link next to each daf that opens it for checking (the daf link itself still opens the reader)
  function reviewLink(tractate, entry) {
    var parts = entry.split(':'),
      a = document.createElement('a');
    a.className = 'rv';
    a.href = 'review.html?tractate=' + encodeURIComponent(tractate) + '&daf=' + parts[0] + '#dr-h';
    a.textContent = '✎';
    a.setAttribute('aria-label', 'Review ' + tractate + ' ' + parts[0]);
    return a;
  }

  // checking one daf
  var cur = null; // { tractate, daf, record, words:[{key,word}], ranges: [...], marks: [] }

  // the links beside each daf lead here, and a signed-out visitor has no review section to land on
  function askToSignIn() {
    var p = new URLSearchParams(location.search),
      daf = p.get('daf');
    if (!p.get('tractate') || !/^\d+[ab]$/.test(daf || '')) return;
    $('gate-h').textContent = 'Sign in to review ' + p.get('tractate') + ' ' + daf;
    $('gate-h').tabIndex = -1;
    $('gate-h').focus({ preventScroll: true });
    $('reviewGate').scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  function openFromUrl() {
    var p = new URLSearchParams(location.search),
      tractate = p.get('tractate'),
      daf = p.get('daf');
    if (tractate && /^\d+[ab]$/.test(daf || '')) openDaf(tractate, daf);
  }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () {
        reject(Error('Could not load ' + src));
      };
      document.body.appendChild(s);
    });
  }
  // the daf's hebrew straight from the library files (never changed here), words split the same way scripts/annotation-worklist.mjs does so the keys match the ones in the annotation
  function wordsOf(daf) {
    var keys = window.IYUN_ANNOTATION.tokenKeys(daf),
      strip = /[֑-ׇ]/g;
    var mishnah = (daf.mishnah || '').trim().split(/\s+/).filter(Boolean);
    var first = (daf.perekFirstWord || '').replace(strip, '');
    if (first && mishnah.length && mishnah[0].replace(strip, '').replace(/[.?,:]/g, '') === first)
      mishnah = mishnah.slice(1);
    var words = mishnah.concat((daf.gemara || '').trim().split(/\s+/).filter(Boolean));
    return keys.map(function (key, i) {
      return { key: key, word: words[i] || '' };
    });
  }
  function openDaf(tractate, dafName) {
    var t = index.tractates.filter(function (x) {
      return x.name === tractate;
    })[0];
    $('dafReview').hidden = false;
    $('drName').textContent = tractate + ' ' + dafName;
    $('drStatus').textContent = 'Loading…';
    $('drRanges').replaceChildren();
    if (!t) {
      $('drStatus').textContent = 'Unknown tractate.';
      return;
    }
    $('drOpen').href = 'gemara.html?tractate=' + encodeURIComponent(tractate) + '&daf=' + dafName;
    var textLoad =
      tractate === 'Berakhot'
        ? loadScript('daf-data.js').then(function () {
            return window.IYUN_DAFS;
          })
        : fetchJson('texts/daf/' + t.slug + '.json').then(function (j) {
            return j.dapim;
          });
    Promise.all([
      loadScript('annotation-data.js'),
      textLoad,
      loadDraft(t.slug),
    ])
      .then(function (res) {
        var daf = res[1].filter(function (d) {
          return d.dafEn === dafName;
        })[0];
        var record = res[2].dapim && res[2].dapim[dafName];
        if (!daf || !record) throw Error('No draft for this daf.');
        // a draft for other hebrew than what the library has now can't be checked, same rule as the reader
        var check = window.IYUN_ANNOTATION.validate(daf, record);
        if (check.errors.length)
          throw Error('The draft does not match the Hebrew: ' + check.errors[0]);
        cur = {
          tractate: tractate,
          daf: dafName,
          record: record,
          words: wordsOf(daf),
          marks: record.ranges.map(function () {
            return { ok: null, problem: 'role', note: '' };
          }),
        };
        renderDafReview();
      })
      .catch(function (e) {
        cur = null;
        $('drStatus').textContent = 'Could not open this daf: ' + e.message;
      });
  }
  function renderDafReview() {
    var rec = cur.record,
      ai = state[cur.tractate] && state[cur.tractate][cur.daf];
    var s = $('drStatus');
    if (rec.status === 'reviewed')
      s.textContent =
        'Reviewed by ' +
        rec.reviewer +
        ' on ' +
        rec.reviewedAt +
        '. Anyone can reopen it if a mistake turns up (tell the maintainers).';
    else if (ai)
      s.textContent =
        'Draft. ' +
        ai.actor +
        ' checked it on ' +
        String(ai.at).slice(0, 10) +
        (ai.verdict === 'agrees' ? ' and agreed' : ' and flagged problems') +
        '. That is an AI check, it is still waiting on a person.';
    else s.textContent = 'Draft, nobody has checked it yet.';
    var box = $('drRanges');
    box.replaceChildren();
    var flags = {};
    ((ai && ai.issues) || []).forEach(function (is) {
      (flags[is.range] = flags[is.range] || []).push(is);
    });
    rec.ranges.forEach(function (range, n) {
      var div = document.createElement('div');
      div.className = 'dr-range';
      var a = cur.words.findIndex(function (w) {
          return w.key === range.start;
        }),
        z = cur.words.findIndex(function (w) {
          return w.key === range.end;
        });
      var he = document.createElement('div');
      he.className = 'dr-he';
      he.lang = 'he';
      he.dir = 'rtl';
      he.textContent = cur.words
        .slice(a, z + 1)
        .filter(function (w) {
          return (range.exclude || []).indexOf(w.key) < 0;
        })
        .map(function (w) {
          return w.word;
        })
        .join(' ');
      var meta = document.createElement('div');
      meta.className = 'dr-meta';
      var role = document.createElement('strong');
      role.textContent = n + 1 + '. ' + (CAT_LABEL[range.cat] || range.cat);
      var en = document.createElement('span');
      en.textContent = range.en || '(no explanation)';
      meta.append(role, en);
      div.append(he, meta);
      (flags[n] || []).forEach(function (is) {
        var f = document.createElement('div');
        f.className = 'dr-flag';
        f.textContent =
          'AI flagged the ' +
          is.problem +
          (is.proposedCat ? ' (suggests ' + is.proposedCat + ')' : '') +
          (is.note ? ': ' + is.note : '') +
          (is.proposedEn ? ' Suggested explanation: ' + is.proposedEn : '');
        div.append(f);
      });
      if (rec.status !== 'reviewed') div.append(checkRow(n, div));
      box.append(div);
    });
    updateButtons();
  }
  function checkRow(n, div) {
    var row = document.createElement('div');
    row.className = 'dr-check';
    function radio(label, value) {
      var l = document.createElement('label');
      var r = document.createElement('input');
      r.type = 'radio';
      r.name = 'dr' + n;
      r.value = value;
      r.addEventListener('change', function () {
        cur.marks[n].ok = value === 'ok';
        div.className = 'dr-range ' + (value === 'ok' ? 'ok' : 'problem');
        sel.hidden = note.hidden = value === 'ok';
        updateButtons();
      });
      l.append(r, ' ' + label);
      return l;
    }
    var sel = document.createElement('select');
    sel.setAttribute('aria-label', 'What is wrong with range ' + (n + 1));
    [
      ['role', 'the role'],
      ['boundary', 'where it starts or ends'],
      ['explanation', 'the explanation'],
    ].forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0];
      op.textContent = o[1];
      sel.append(op);
    });
    sel.hidden = true;
    sel.addEventListener('change', function () {
      cur.marks[n].problem = sel.value;
    });
    var note = document.createElement('input');
    note.type = 'text';
    note.placeholder = 'What should it be?';
    note.setAttribute('aria-label', 'Note for range ' + (n + 1));
    note.hidden = true;
    note.addEventListener('input', function () {
      cur.marks[n].note = note.value;
    });
    row.append(radio('Correct', 'ok'), radio('Problem', 'bad'), sel, note);
    return row;
  }
  // the sign-off needs every range marked correct + a name + the confirm box, the problem report needs at least one problem
  function updateButtons() {
    if (!cur) return;
    var done = cur.record.status !== 'reviewed';
    var all = cur.marks.every(function (m) {
        return m.ok === true;
      }),
      anyBad = cur.marks.some(function (m) {
        return m.ok === false;
      }),
      named = $('drName2').value.trim().length >= 2;
    $('drSignoff').disabled = !(done && all && named && $('drConfirm').checked);
    $('drIssues').disabled = !(done && anyBad && named);
  }
  $('drName2').addEventListener('input', updateButtons);
  $('drConfirm').addEventListener('change', updateButtons);
  $('drSignoff').addEventListener('click', function () {
    var so = {
      tractate: cur.tractate,
      daf: cur.daf,
      reviewer: $('drName2').value.trim(),
      reviewedAt: new Date().toISOString().slice(0, 10),
    };
    var filename = 'signoff-' + so.tractate.replace(/\s+/g, '_') + '-' + so.daf + '.json';
    downloadJson(filename, so);
    $('drMsg').textContent =
      'Downloaded ' +
      filename +
      '. Send it to the maintainers, they apply it from there. The daf stays a draft until they do.';
  });
  $('drIssues').addEventListener('click', function () {
    var issues = [];
    cur.marks.forEach(function (m, n) {
      if (m.ok === false) issues.push({ range: n, problem: m.problem, note: m.note || '' });
    });
    var report = {
      kind: 'human-issues',
      tractate: cur.tractate,
      daf: cur.daf,
      actor: $('drName2').value.trim(),
      verdict: 'issues',
      issues: issues,
      note: '',
    };
    var filename = 'issues-' + cur.tractate.replace(/\s+/g, '_') + '-' + cur.daf + '.json';
    downloadJson(filename, report);
    $('drMsg').textContent =
      'Downloaded ' +
      filename +
      '. Send it to the maintainers, they record it from there.';
  });

  $('signoff').addEventListener('submit', function (e) {
    e.preventDefault();
    var so = {
      tractate: $('soTractate').value.trim(),
      daf: $('soDaf').value.trim().toLowerCase(),
      reviewer: $('soName').value.trim(),
      reviewedAt: new Date().toISOString().slice(0, 10),
    };
    // the daf must look like "2a" and the reviewer name must be at least two characters
    if (
      !so.tractate ||
      !/^\d+[ab]$/.test(so.daf) ||
      so.reviewer.length < 2 ||
      !$('soConfirm').checked
    ) {
      $('soMsg').textContent = 'Please complete every field and confirm your review.';
      return;
    }
    // the sign-off is downloaded, not sent, b/c maintainers apply it with a script
    var filename = 'signoff-' + so.tractate.replace(/\s+/g, '_') + '-' + so.daf + '.json';
    downloadJson(filename, so);
    $('soMsg').textContent =
      'Downloaded ' +
      filename +
      '. Send it to the maintainers; they apply it from there.';
  });
  // This queue reads only books in the reader's own index. An edition listing
  // is never evidence of an accurate translation or a signed review.
  if ($('libraryReview')) setupTranslations();

  async function setupTranslations() {
    const lib = window.IYUN_LIB;
    const book = $('libBook'), section = $('libSection'), status = $('libStatus');
    const prev = $('libPrev'), next = $('libNext'), more = $('libMore');
    const gaps = $('libGaps'), pairs = $('libPairs');
    const labels = {
      available: 'English listed', missing: 'No English listed',
      held: 'English withheld', unknown: 'Availability unknown',
    };
    let record, entries = [], generation = 0, lines = [], cursor = 0;
    function element(tag, text, className) {
      const node = document.createElement(tag);
      node.textContent = text;
      if (className) node.className = className;
      return node;
    }
    function reset() {
      generation++;
      pairs.replaceChildren();
      lines = [];
      cursor = 0;
      gaps.disabled = true;
      more.hidden = true;
      prev.disabled = next.disabled = true;
      $('libCounts').textContent = '';
      return generation;
    }
    function renderLine(line) {
      if (line.node) { pairs.append(line.node); return; }
      const node = element('article', '', 'dr-range' + (line.gap ? ' problem' : ''));
      node.append(element('strong', 'Line ' + line.number));
      const he = element('p', line.he || 'Hebrew missing', line.he ? 'dr-he' : 'dr-flag');
      if (line.he) { he.lang = 'he'; he.dir = 'rtl'; }
      node.append(he, element('p', line.en || (record.enWithheld ? 'English withheld' : 'English missing'),
        line.en ? '' : 'dr-flag'));
      const detail = element('details', '');
      detail.append(element('summary', 'Report a problem'));
      // Construct the form on demand, keeping a long section inexpensive.
      detail.addEventListener('toggle', function () {
        if (!detail.open || detail.querySelector('form')) return;
        const form = element('form', '', 'review-form');
        const kind = element('select', '');
        for (const value of ['Translation', 'Alignment', 'Missing text', 'Source or edition', 'Other'])
          kind.add(new Option(value, value));
        if (line.gap) kind.value = record.enWithheld ? 'Source or edition' : 'Missing text';
        const note = element('textarea', '');
        note.required = true;
        note.maxLength = 1500;
        const reason = element('label', 'Problem'), explanation = element('label', 'What needs checking?');
        reason.append(kind);
        explanation.append(note);
        const save = element('button', 'Download issue report', 'btn');
        save.type = 'submit';
        const msg = element('p', '', 'small');
        msg.setAttribute('role', 'status');
        form.append(reason, explanation, save, msg);
        detail.append(form);
        const context = {
          kind: 'library-translation-issue', schema: 1, title: book.value,
          section: section.value, line: line.number,
          hebrewEdition: record.heV?.title || null, englishEdition: record.enV?.title || null,
        };
        form.addEventListener('submit', async function (event) {
          event.preventDefault();
          if (!note.value.trim()) { msg.textContent = 'Describe the problem first.'; return; }
          const report = { ...context, problem: kind.value, note: note.value.trim() };
          try {
            const bytes = new TextEncoder().encode(JSON.stringify([line.he, line.en]));
            const digest = await crypto.subtle.digest('SHA-256', bytes);
            report.pairSha256 = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
            downloadJson('translation-' + report.pairSha256.slice(0, 12) + '.json', report);
            msg.textContent = 'Report downloaded. Send the file to the maintainers for review.';
          } catch {
            msg.textContent = 'Could not prepare the report. Keep your note and try again over HTTPS.';
          }
        });
      });
      node.append(detail);
      line.node = node;
      pairs.append(node);
    }
    function appendLines() {
      let shown = 0;
      while (cursor < lines.length && shown < 25) {
        const line = lines[cursor++];
        if (!gaps.checked || line.gap) { renderLine(line); shown++; }
      }
      more.hidden = cursor === lines.length;
    }
    gaps.onchange = function () {
      // Keep in-progress notes attached to their original source lines.
      pairs.replaceChildren();
      cursor = 0;
      appendLines();
    };
    more.onclick = appendLines;
    async function openSection() {
      const token = reset();
      const item = record.outline[section.selectedIndex];
      status.textContent = 'Loading section…';
      try {
        const data = await lib.section(record, item);
        if (generation !== token) return;
        lines = data.pairs.map(({ he, en }, i) => ({
          he, en, number: i + 1, gap: !he.trim() || !en.trim(),
        }));
        const missingHe = lines.filter(x => !x.he.trim()).length;
        const missingEn = lines.filter(x => !x.en.trim()).length;
        status.textContent = book.value + ' · ' + section.value;
        $('libCounts').textContent = lines.length + ' lines · ' +
          lines.filter(x => !x.gap).length + ' with both texts · ' + missingHe +
          ' without Hebrew · ' + missingEn + (record.enWithheld ? ' with English withheld' : ' without English');
        cursor = 0;
        gaps.disabled = false;
        gaps.checked = false;
        appendLines();
      } catch {
        if (generation === token) status.textContent = 'Could not load this section. Try another section or reconnect.';
      }
      if (generation === token) {
        prev.disabled = section.selectedIndex <= 0;
        next.disabled = section.selectedIndex >= section.length - 1;
      }
    }
    section.onchange = openSection;
    prev.onclick = () => { section.selectedIndex--; openSection(); };
    next.onclick = () => { section.selectedIndex++; openSection(); };
    async function openBook() {
      const token = reset();
      section.replaceChildren();
      section.disabled = true;
      $('libEdition').textContent = '';
      if (!book.value) { status.textContent = book.options[0].text; return; }
      status.textContent = 'Loading ' + book.value + '…';
      try {
        const rec = await lib.book(book.value);
        if (generation !== token) return;
        if (!rec.outline?.length) throw Error('No sections');
        record = rec;
        for (const item of rec.outline) section.add(new Option(item.id, item.id));
        section.disabled = false;
        $('libEdition').textContent = 'Hebrew · ' + lib.licenseText(rec.heV, 'edition unavailable') +
          ' / English · ' + (rec.enWithheld ? 'withheld' : lib.licenseText(rec.enV, 'edition unavailable'));
        await openSection();
      } catch {
        if (generation === token) status.textContent = 'This title is unavailable. Choose another or reconnect.';
      }
    }
    book.onchange = openBook;
    function filter() {
      const query = $('libQuery').value.trim().toLowerCase();
      const group = $('libGroup').value, mode = $('libFilter').value;
      const matches = entries.filter(e => (!group || e.group === group) &&
        (!mode || mode === e.mode) && e.search.includes(query));
      book.replaceChildren(new Option(matches.length ? 'Choose from ' + matches.length + ' titles' : 'No titles match', ''));
      for (const e of matches) book.add(new Option(e.title + ' · ' + labels[e.mode], e.title));
      book.disabled = !matches.length;
      openBook();
    }
    try {
      const [names, rights] = await Promise.all([
        lib.load(), fetchJson('texts/rights-manifest.json').catch(() => null),
      ]);
      const commentary = new Set(Object.values(names.commentaries || {}).flat());
      for (const [title, slug] of Object.entries(names.books)) {
        const info = rights?.books?.[slug];
        if (info?.action === 'withhold') continue;
        const mode = info?.action === 'strip-en' ? 'held' : info?.action !== 'ship' ? 'unknown' :
          info.en && info.en.present !== false ? 'available' : 'missing';
        const place = lib.catalogPlace(title);
        const group = commentary.has(title) ? 'Commentaries' : place?.category || 'Other works';
        entries.push({ title, group, mode, search: (title + ' ' + (place?.name || '')).toLowerCase() });
      }
      entries.sort((a, b) => a.title.localeCompare(b.title));
      const groups = [...new Set(entries.map(e => e.group))].sort();
      for (const group of groups) $('libGroup').add(new Option(group, group));
      const totals = [entries.length + ' titles'];
      for (const [key, label] of Object.entries(labels)) {
        const n = entries.filter(e => e.mode === key).length;
        if (n) totals.push(n + ' ' + label);
      }
      $('libTotals').textContent = totals.join(' / ') + '. Edition listings do not measure accuracy or completeness.';
      $('libQuery').oninput = $('libGroup').onchange = $('libFilter').onchange = filter;
      filter();
    } catch {
      $('libTotals').textContent = 'Library index unavailable. Reconnect and reload to try again.';
      $('libTools').hidden = true;
    }
  }

  function downloadJson(filename, data) {
    var blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }),
      a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
  }
})();
