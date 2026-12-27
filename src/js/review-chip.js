// one steady badge for how far the shakla v'tarya markup on this daf has been checked, instead of repeating a warning on every tap, states come only from data the build already has: IYUN_ANNOTATION_STATUS (draft | reviewed), IYUN_AI_CHECK (an ai check that still applies to this draft) + the record's reviewer/reviewedAt, an ai check is never shown as a person's review, all text goes in w/ textContent
(function () {
  'use strict';
  var LADDER = [
    ['draft', 'Draft', 'A machine-assisted draft. A person has not signed it off.'],
    [
      'ai',
      'AI-checked',
      'An AI compared it with the Hebrew. That is a second opinion, not a review. A person still has to check it.',
    ],
    [
      'reviewed',
      'Reviewed by a person',
      'A named person checked every range against the Hebrew and signed it off.',
    ],
  ];
  var chips = [],
    dialog = null,
    lastFocus = null;

  function state() {
    var id = window.IYUN_DAF_ID;
    var st = window.IYUN_ANNOTATION_STATUS && window.IYUN_ANNOTATION_STATUS[id];
    if (!st) return null; // no preset markup on this daf, nothing to label
    if (st === 'reviewed') {
      var rec = window.IYUN_DEFAULT_MARKS && window.IYUN_DEFAULT_MARKS[id];
      return {
        key: 'reviewed',
        label: 'Reviewed by a person',
        who: rec && rec.reviewer ? rec.reviewer : '',
        when: rec && rec.reviewedAt ? rec.reviewedAt : '',
      };
    }
    var ai = window.IYUN_AI_CHECK && window.IYUN_AI_CHECK[id];
    if (ai && ai.verdict === 'issues')
      return {
        key: 'flagged',
        label: 'AI flagged issues · needs a person',
        actor: ai.actor || 'An AI',
      };
    if (ai) return { key: 'ai', label: 'AI-checked · needs a person', actor: ai.actor || 'An AI' };
    return { key: 'draft', label: 'Draft · not reviewed' };
  }
  function make(cls) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'review-chip ' + cls;
    b.setAttribute('aria-haspopup', 'dialog');
    b.addEventListener('click', function () {
      open(b);
    });
    return b;
  }
  function mount() {
    if (chips.length) return;
    var amud = document.getElementById('mobileAmud');
    var prev = document.getElementById('mobilePrev');
    if (amud && prev) {
      var a = make('review-chip-amud');
      prev.after(a);
      chips.push(a);
    }
    var name = document.getElementById('mbName');
    if (name) {
      var m = make('review-chip-bar');
      name.after(m);
      chips.push(m);
    }
  }
  function render() {
    mount();
    var s = state();
    chips.forEach(function (c) {
      c.hidden = !s;
      if (!s) return;
      c.dataset.state = s.key;
      c.textContent = s.label;
      c.setAttribute('aria-label', 'Markup status: ' + s.label + '. Tap for what this means.');
    });
    if (dialog && !dialog.hidden) fill();
  }
  // what this daf actually has, counted from its own data, so a student can tell missing from present
  function coverage() {
    var id = window.IYUN_DAF_ID;
    var D = (window.IYUN_DAFS || []).filter(function (d) {
      return d.id === id;
    })[0];
    if (!D) return [];
    var withEn = function (list) {
      return (list || []).filter(function (c) {
        return c && c.en;
      }).length;
    };
    var line = function (label, have, total, none) {
      if (!total) return [label, none];
      if (have === total) return [label, 'all ' + total];
      if (!have) return [label, 'none yet (0 of ' + total + ')'];
      return [label, have + ' of ' + total];
    };
    var marks = window.IYUN_DEFAULT_MARKS && window.IYUN_DEFAULT_MARKS[id];
    var n = marks && marks.ranges ? marks.ranges.length : 0;
    return [
      line('Gemara translation', withEn(D.translations), (D.translations || []).length, 'none'),
      line('Rashi translation', withEn(D.rashi), (D.rashi || []).length, 'no Rashi on this daf'),
      line(
        'Tosafot translation',
        withEn(D.tosafot),
        (D.tosafot || []).length,
        'no Tosafot on this daf'
      ),
      ['Argument markup', n ? n + ' phrases (see status above)' : 'none'],
    ];
  }
  function fill() {
    var s = state();
    dialog.textContent = '';
    var h = document.createElement('h2');
    h.className = 'rc-title';
    h.id = 'rcTitle';
    h.textContent = 'About the markup on this daf';
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'rc-x';
    x.setAttribute('aria-label', 'Close');
    x.textContent = '✕';
    x.addEventListener('click', close);
    dialog.append(x, h);
    var now = document.createElement('p');
    now.className = 'rc-now';
    if (!s)
      now.textContent = 'This daf has no preset markup. Marking it by hand is always available.';
    else if (s.key === 'reviewed')
      now.textContent =
        'Reviewed by a person' +
        (s.who ? ': ' + s.who : '') +
        (s.when ? ' on ' + s.when : '') +
        '.';
    else if (s.key === 'flagged')
      now.textContent =
        s.actor + ' checked it and listed problems. It is a draft: no person has reviewed it.';
    else if (s.key === 'ai')
      now.textContent =
        s.actor + ' checked it and agreed. That is not a review: no person has reviewed it.';
    else now.textContent = 'This is a machine-assisted draft. No person has reviewed and signed it off.';
    dialog.appendChild(now);
    // Keep the method on the record separate from review status: automated checks
    // never confer human sign-off, even when the draft is source-aligned.
    var rec = window.IYUN_DEFAULT_MARKS && window.IYUN_DEFAULT_MARKS[window.IYUN_DAF_ID];
    if (rec && typeof rec.argSource === 'string' && rec.argSource.trim()) {
      var method = document.createElement('p');
      method.className = 'rc-arg-source';
      method.textContent = 'Argument-group method: ' + rec.argSource;
      dialog.appendChild(method);
    }
    var cov = document.createElement('dl');
    cov.className = 'rc-cov';
    cov.setAttribute('aria-label', 'What this daf has');
    coverage().forEach(function (row) {
      var dt = document.createElement('dt'),
        dd = document.createElement('dd');
      dt.textContent = row[0];
      dd.textContent = row[1];
      cov.append(dt, dd);
    });
    dialog.appendChild(cov);
    var ul = document.createElement('ul');
    ul.className = 'rc-ladder';
    LADDER.forEach(function (row) {
      var on =
        s &&
        (row[0] === s.key ||
          (row[0] === 'ai' && s.key === 'flagged') ||
          (row[0] === 'draft' && false));
      var li = document.createElement('li');
      if (on) li.className = 'on';
      var b = document.createElement('strong');
      b.textContent = row[1];
      li.append(b, document.createTextNode(' ' + row[2]));
      ul.appendChild(li);
    });
    dialog.appendChild(ul);
    var note = document.createElement('p');
    note.className = 'rc-note';
    note.textContent =
      'The Hebrew text itself is never changed by any of this. Only a named person signing off marks a daf Reviewed, and an AI check never does.';
    dialog.appendChild(note);
    var a = document.createElement('a');
    a.className = 'rc-link';
    a.href =
      'review.html?tractate=' +
      encodeURIComponent(window.IYUN_TRACTATE || '') +
      '&daf=' +
      encodeURIComponent(window.IYUN_DAF_EN || '');
    a.textContent = s && s.key === 'reviewed' ? 'See the review record' : 'Help review this daf';
    dialog.appendChild(a);
  }
  function open(from) {
    lastFocus = from || document.activeElement;
    if (!dialog) {
      dialog = document.createElement('div');
      dialog.className = 'rc-dialog';
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-labelledby', 'rcTitle');
      dialog.setAttribute('aria-modal', 'true');
      // focus stays in the dialog while it is open (tab wraps), so a keyboard user cannot end up behind it
      dialog.addEventListener('keydown', function (e) {
        if (e.key !== 'Tab') return;
        var items = dialog.querySelectorAll('button, a[href]');
        if (!items.length) return;
        var first = items[0],
          last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      });
      // escape closes it wherever focus is
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && dialog && !dialog.hidden) close();
      });
      document.body.appendChild(dialog);
    }
    fill();
    dialog.hidden = false;
    var x = dialog.querySelector('.rc-x');
    if (x) x.focus();
  }
  function close() {
    if (dialog) dialog.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  window.addEventListener('iyun:daf', function (e) {
    window.IYUN_DAF_ID = e.detail && e.detail.id;
    window.IYUN_DAF_EN = e.detail && e.detail.daf;
    render();
  });
  window.IYUN_REVIEW_CHIP = { state: state, open: open, close: close };
})();
