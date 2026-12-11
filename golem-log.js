// Ask panel for the reader: a conversation about the passage you are studying.
// Questions go through the same server route as before (cloud.askAI), with the same sign-in,
// rate limit and size limits. Earlier turns of the conversation travel inside the passage field so a
// follow-up knows what came before; the total still fits the server's 12,000 character cap.
// Conversations are saved in this browser only. An answer is always labelled as an AI explanation and
// the text it was asked about is shown separately, so the two are never mixed up.
//
// IYUN_GOLEM.mount(root, { ref, label, passage(), goTo?(i), cloud })
//   ref      what the conversation is about, e.g. "daf:Berakhot:2a" (conversations are listed per ref)
//   label    how to show that ref to a person, e.g. "Berakhot 2a"
//   passage  () => the text to ground answers in
(function () {
  'use strict';
  var KEY = 'iyun.golem.v1';
  var MAX_CONVERSATIONS = 30,
    MAX_TURNS = 40,
    MAX_ANSWER = 4000,
    MAX_QUESTION = 1000,
    MAX_PASSAGE = 12000,
    HISTORY_TURNS = 3;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function uid() {
    return window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY) || '{}');
      var list = Array.isArray(d.conversations) ? d.conversations : [];
      return list
        .filter(function (c) {
          return c && typeof c.id === 'string' && typeof c.ref === 'string' && Array.isArray(c.turns);
        })
        .slice(0, MAX_CONVERSATIONS)
        .map(function (c) {
          return {
            id: c.id,
            ref: c.ref.slice(0, 120),
            label: String(c.label || c.ref).slice(0, 120),
            created: Number(c.created) || 0,
            turns: c.turns
              .filter(function (t) {
                return t && typeof t.q === 'string' && typeof t.a === 'string';
              })
              .slice(-MAX_TURNS)
              .map(function (t) {
                return { q: t.q.slice(0, MAX_QUESTION), a: t.a.slice(0, MAX_ANSWER), at: Number(t.at) || 0 };
              }),
          };
        });
    } catch (e) {
      return [];
    }
  }
  function store(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ conversations: list.slice(0, MAX_CONVERSATIONS) }));
      return true;
    } catch (e) {
      return false;
    }
  }
  function titleOf(q) {
    var t = q.replace(/\s+/g, ' ').trim();
    return t.length > 48 ? t.slice(0, 47) + '…' : t;
  }

  window.IYUN_GOLEM = {
    mount: function (root, opts) {
      var cloud = opts.cloud;
      var all = load();
      var current = null; // the open conversation, or null for a fresh one not yet saved
      var section = el('section', 'golem');
      root.append(section);

      var note = el('p', 'study-answer-label', 'AI-assisted explanation · check it against the original text');
      var picker = el('select', 'ws-field');
      picker.setAttribute('aria-label', 'Conversation');
      var bar = el('div', 'ws-toolbar');
      function tool(text, fn) {
        var b = el('button', 'ws-btn', text);
        b.type = 'button';
        b.onclick = fn;
        bar.append(b);
        return b;
      }
      tool('New conversation', function () {
        current = null;
        renderPicker();
        renderLog();
        field.focus();
      });
      var delBtn = tool('Delete', function () {
        if (!current) return;
        all = all.filter(function (c) {
          return c.id !== current.id;
        });
        store(all);
        current = null;
        renderPicker();
        renderLog();
      });
      var exportBtn = tool('Save as text', function () {
        if (!current || !current.turns.length) return;
        var text = current.label + '\n\n' + current.turns.map(function (t) {
          return 'Q: ' + t.q + '\nA (AI-assisted, check against the source): ' + t.a;
        }).join('\n\n');
        var url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
        var a = el('a');
        a.href = url;
        a.download = 'iyun-conversation.txt';
        a.click();
        setTimeout(function () {
          URL.revokeObjectURL(url);
        }, 1000);
      });

      var log = el('div', 'golem-history');
      log.setAttribute('role', 'log');
      log.setAttribute('aria-label', 'Questions and answers');
      var form = el('form', 'golem-form');
      var field = el('textarea', 'ws-field');
      field.rows = 3;
      field.maxLength = MAX_QUESTION;
      field.placeholder = 'Ask about ' + opts.label + '…';
      field.setAttribute('aria-label', 'Your question');
      var counter = el('span', 'ws-mini');
      var send = el('button', 'ws-btn primary', 'Ask');
      send.type = 'submit';
      var cancel = el('button', 'ws-btn', 'Cancel');
      cancel.type = 'button';
      cancel.hidden = true;
      var row = el('div', 'ws-toolbar');
      row.append(send, cancel, counter);
      form.append(field, row);
      var status = el('p', 'ws-status');
      status.setAttribute('role', 'status');
      var sourceBox = el('details', 'golem-source');
      var sum = el('summary', null, 'Original text this answer is based on');
      var sourceText = el('div', 'golem-source-text');
      sourceText.dir = 'auto';
      sourceBox.append(sum, sourceText);
      section.append(note, picker, bar, log, form, status, sourceBox);

      field.addEventListener('input', function () {
        counter.textContent = MAX_QUESTION - field.value.length + ' characters left';
      });
      field.dispatchEvent(new Event('input'));
      // Ctrl/Cmd+Enter sends from the keyboard
      field.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          form.requestSubmit();
        }
      });

      function renderPicker() {
        picker.replaceChildren();
        var fresh = el('option', null, 'New conversation about ' + opts.label);
        fresh.value = '';
        picker.append(fresh);
        all.forEach(function (c) {
          var o = el('option', null, c.label + ' · ' + (c.turns[0] ? titleOf(c.turns[0].q) : 'empty'));
          o.value = c.id;
          picker.append(o);
        });
        picker.value = current ? current.id : '';
        delBtn.disabled = exportBtn.disabled = !current;
      }
      picker.onchange = function () {
        current =
          all.filter(function (c) {
            return c.id === picker.value;
          })[0] || null;
        renderPicker();
        renderLog();
      };
      function renderLog() {
        log.replaceChildren();
        var turns = current ? current.turns : [];
        if (!turns.length) log.append(el('p', 'ws-mini', 'Ask a question about this passage. Follow-up questions remember what you asked before in this conversation.'));
        turns.forEach(function (t) {
          var item = el('article', 'golem-turn');
          var q = el('p', 'golem-q');
          q.append(el('strong', null, 'You asked'), document.createTextNode(' ' + t.q));
          var a = el('div', 'golem-a');
          a.append(el('small', 'study-answer-label', 'AI-assisted explanation'), el('p', null, t.a));
          item.append(q, a);
          log.append(item);
        });
        log.scrollTop = log.scrollHeight;
      }

      var pending = null;
      cancel.onclick = function () {
        if (pending) pending.abort();
      };
      form.onsubmit = async function (e) {
        e.preventDefault();
        var question = field.value.trim();
        if (!question || pending) return;
        var passage = String(opts.passage() || '').trim();
        if (!passage) {
          status.textContent = 'There is no text on the page to ask about yet.';
          return;
        }
        // Earlier turns go first-class into the grounding text; the passage is clipped to leave them room.
        var history = current
          ? current.turns.slice(-HISTORY_TURNS).map(function (t) {
              return 'Earlier question: ' + t.q + '\nEarlier answer: ' + t.a.slice(0, 600);
            }).join('\n\n')
          : '';
        var room = MAX_PASSAGE - (history ? history.length + 40 : 0);
        var grounded = passage.slice(0, Math.max(2000, room)) + (history ? '\n\nConversation so far:\n' + history : '');
        sourceText.textContent = passage.slice(0, 1500) + (passage.length > 1500 ? '…' : '');
        pending = new AbortController();
        send.disabled = true;
        cancel.hidden = false;
        form.setAttribute('aria-busy', 'true');
        status.textContent = 'Thinking…';
        try {
          var answer = await cloud.askAI(question, grounded.slice(0, MAX_PASSAGE), { signal: pending.signal });
          if (!current) {
            current = { id: uid(), ref: opts.ref, label: opts.label, created: Date.now(), turns: [] };
            all.unshift(current);
            all = all.slice(0, MAX_CONVERSATIONS);
          }
          current.turns.push({ q: question, a: String(answer || 'No answer returned.').slice(0, MAX_ANSWER), at: Date.now() });
          current.turns = current.turns.slice(-MAX_TURNS);
          var saved = store(all);
          field.value = '';
          field.dispatchEvent(new Event('input'));
          status.textContent = saved ? 'Saved on this device.' : 'Answered, but this browser would not save the conversation.';
          renderPicker();
          renderLog();
        } catch (err) {
          status.textContent = err && err.name === 'AbortError' ? 'Cancelled. Nothing was saved.' : (err && err.message) || 'The question could not be answered.';
        } finally {
          pending = null;
          send.disabled = false;
          cancel.hidden = true;
          form.removeAttribute('aria-busy');
        }
      };

      // open the most recent conversation about this passage, if there is one
      current =
        all.filter(function (c) {
          return c.ref === opts.ref;
        })[0] || null;
      renderPicker();
      renderLog();
      return {
        destroy: function () {
          if (pending) pending.abort();
        },
      };
    },
  };
})();
