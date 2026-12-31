// a personal flowchart is the person's own sketch of an argument (boxes to drag, connect, rename and link to a passage), kept in this browser and apart from the reviewed shakla v'tarya markup, which it never reads or changes; mount(root, { key, ref, current, text, open }) where key is the localStorage key holding { [ref]: [steps] }, older saves without x/y are laid out on load
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var MAX_STEPS = 60,
    MAX_LABEL = 160,
    NODE_W = 150,
    NODE_H = 54,
    GAP_X = 28,
    GAP_Y = 64;

  var roles = ['Statement', 'Question', 'Position', 'Disagreement', 'Support', 'Objection',
    'Answer', 'Rejected view', 'Conclusion', 'Unresolved'];
  function roleOf(value) {
    return roles.includes(value) ? value : '';
  }
  function caption(n) {
    return (n.role ? '[' + n.role + '] ' : '') + n.label;
  }
  function uid() {
    return window.crypto && window.crypto.randomUUID
      ? window.crypto.randomUUID()
      : Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function svg(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) {
      n.setAttribute(k, attrs[k]);
    });
    return n;
  }

  // saved data is untrusted: it may be old, hand-edited or imported, keep only what is well formed
  function clean(list) {
    if (!Array.isArray(list)) return [];
    var seen = Object.create(null);
    var nodes = list
      .filter(function (x) {
        return x && typeof x.label === 'string';
      })
      .slice(0, MAX_STEPS)
      .map(function (x) {
        var id = typeof x.id === 'string' && x.id.length > 0 && x.id.length < 80 && !seen[x.id] ? x.id : uid();
        seen[id] = true;
        return {
          id: id,
          segment: Number.isSafeInteger(x.segment) && x.segment >= 0 ? x.segment : null,
          role: roleOf(x.role),
          label: x.label.slice(0, MAX_LABEL),
          parent: typeof x.parent === 'string' ? x.parent : null,
          x: Number.isFinite(x.x) ? Math.round(x.x) : null,
          y: Number.isFinite(x.y) ? Math.round(x.y) : null,
        };
      });
    var byId = Object.create(null);
    nodes.forEach(function (n) {
      byId[n.id] = n;
    });
    nodes.forEach(function (n) {
      if (n.parent === n.id || !byId[n.parent]) n.parent = null;
    });
    // break any cycle by cutting the link where the walk meets itself
    nodes.forEach(function (n) {
      var walked = Object.create(null);
      var at = n;
      walked[n.id] = true;
      while (at.parent) {
        if (walked[at.parent]) {
          at.parent = null;
          break;
        }
        walked[at.parent] = true;
        at = byId[at.parent];
      }
    });
    return nodes;
  }

  // place steps that have no position yet: children under their parent, leaves left to right
  function layout(nodes) {
    var need = nodes.some(function (n) {
      return n.x == null || n.y == null;
    });
    if (!need) return;
    var kids = Object.create(null);
    nodes.forEach(function (n) {
      (kids[n.parent || ''] = kids[n.parent || ''] || []).push(n);
    });
    var cursor = 0;
    function place(n, depth) {
      var ch = kids[n.id] || [];
      var x;
      if (!ch.length) {
        x = cursor;
        cursor += NODE_W + GAP_X;
      } else {
        ch.forEach(function (c) {
          place(c, depth + 1);
        });
        x = (ch[0].x + ch[ch.length - 1].x) / 2;
      }
      if (n.x == null) n.x = Math.round(x);
      if (n.y == null) n.y = depth * (NODE_H + GAP_Y);
    }
    (kids[''] || []).forEach(function (r) {
      place(r, 0);
    });
  }

  function wrapLabel(text, per) {
    var words = text.split(/\s+/),
      lines = [''];
    words.forEach(function (w) {
      var last = lines[lines.length - 1];
      if ((last + ' ' + w).trim().length <= per) lines[lines.length - 1] = (last + ' ' + w).trim();
      else lines.push(w);
    });
    if (lines.length > 2) {
      lines = lines.slice(0, 2);
      lines[1] = lines[1].slice(0, per - 1) + '…';
    }
    return lines;
  }

  window.IYUN_PERSONAL_FLOW = {
    clean: clean,
    mount: function (root, opts) {
      var section = el('section', 'personal-flow');
      root.append(section);
      // the reader used to include the generated tractate file id in the key, prefer the exact old key and never combine two saved charts
      var ref = opts.ref;
      function storedKey(all) {
        var parts = /^daf:([^:]+):(?:[a-z0-9-]+-[0-9a-f]{6}:)?(\d{1,3}[ab])$/.exec(opts.ref);
        if (!parts || Object.hasOwn(all, opts.ref)) return opts.ref;
        var short = 'daf:' + parts[1] + ':' + parts[2];
        if (short !== opts.ref || Object.hasOwn(all, short)) return short;
        var matches = Object.keys(all).filter(function (key) {
          var old = /^daf:([^:]+):[a-z0-9-]+-[0-9a-f]{6}:(\d{1,3}[ab])$/.exec(key);
          return old && old[1] === parts[1] && old[2] === parts[2];
        });
        return matches.length === 1 ? matches[0] : short;
      }
      function readAll() {
        try {
          var storage = opts.storage || localStorage;
          var raw = storage.getItem(opts.key);
          var all = raw == null ? {} : JSON.parse(raw);
          if (!all || typeof all !== 'object' || Array.isArray(all)) return null;
          var key = storedKey(all);
          var value = all[key];
          if (value !== undefined && (!Array.isArray(value) || value.length > MAX_STEPS ||
              value.some(function (n) { return !n || typeof n.label !== 'string'; }))) return null;
          return { key: key, all: all, saved: JSON.stringify(value), owner: storage.getItem('iyun.cloud.owner') };
        } catch (e) {
          return null;
        }
      }
      var baseline = readAll();
      if (baseline) ref = baseline.key;
      var nodes = clean(baseline && baseline.all[ref]);
      function currentStore() {
        var live = readAll();
        return baseline && live && live.key === ref && baseline.owner === live.owner && baseline.saved === live.saved
          ? live.all : null;
      }
      layout(nodes);
      if (opts.onChange) opts.onChange(nodes);
      var selected = null,
        view = { x: -20, y: -20, k: 1 },
        undoStack = [],
        redoStack = [];
      var status = el('p', 'ws-status');
      status.setAttribute('role', 'status');

      var warning = el('p', 'ws-status');
      warning.setAttribute('role', 'alert');
      warning.hidden = true;
      function unsaved(message) {
        warning.hidden = false;
        warning.textContent = message;
        status.textContent = '';
        return false;
      }
      function persist() {
        try {
          var data = currentStore();
          if (!data) return unsaved('This chart or account changed, or storage is unreadable. Your changes are unsaved. Copy the outline before reopening.');

          // defineProperty keeps a ref like "__proto__" from becoming a real prototype change
          Object.defineProperty(data, ref, { value: nodes, enumerable: true, writable: true, configurable: true });
          (opts.storage || localStorage).setItem(opts.key, JSON.stringify(data));
          baseline.saved = JSON.stringify(nodes);
          warning.hidden = true;
          if (opts.onChange) opts.onChange(nodes);
          return true;
        } catch (e) {
          return unsaved('Storage is full or blocked. Copy the outline before leaving.');
        }
      }
      var snapshot = function () {
        return JSON.stringify(nodes);
      };
      // call before every change so undo can come back to this state
      function remember() {
        undoStack.push(snapshot());
        if (undoStack.length > 100) undoStack.shift();
        redoStack = [];
      }
      function commit(message) {
        if (persist() && message) status.textContent = message;
        draw();
      }
      function restore(from, to, label) {
        if (!from.length) return;
        to.push(snapshot());
        nodes = clean(JSON.parse(from.pop()));
        if (selected && !nodes.some(function (n) { return n.id === selected; })) selected = null;
        commit(label);
      }
      function byId(id) {
        return nodes.filter(function (n) {
          return n.id === id;
        })[0];
      }
      function descendants(id) {
        var ids = Object.create(null);
        ids[id] = true;
        var grew = true;
        while (grew) {
          grew = false;
          nodes.forEach(function (n) {
            if (ids[n.parent] && !ids[n.id]) {
              ids[n.id] = true;
              grew = true;
            }
          });
        }
        return ids;
      }

      section.append(el('h3', null, 'My flowchart'));
      section.append(
        el('p', null, 'Draw the argument and choose a role for each step if you wish. This is your private sketch. It is not rabbi-reviewed.')
      );
      var bar = el('div', 'ws-toolbar');
      function tool(text, fn, label) {
        var b = el('button', 'ws-btn', text);
        b.type = 'button';
        if (label) b.setAttribute('aria-label', label);
        b.onclick = fn;
        bar.append(b);
        return b;
      }
      // the full flowcharts page has no reader, so there a step is only added, the link to a passage is made in the reader
      var addLabel = opts.linksToPassage === false ? 'Add a step' : 'Add this passage';
      var addBtn = tool(addLabel, function () {
        if (nodes.length >= MAX_STEPS) {
          status.textContent = 'A chart can have up to ' + MAX_STEPS + ' steps.';
          return;
        }
        var i = opts.current();
        var text = Number.isSafeInteger(i) && i >= 0 ? opts.text(i) : '';
        var parent = selected ? byId(selected) : null;
        remember();
        var node = {
          id: uid(),
          segment: Number.isSafeInteger(i) && i >= 0 && text ? i : null,
          role: '',
          label: input.value.trim() || (text ? text.split(/\s+/).slice(0, 4).join(' ') : 'New step'),
          parent: parent ? parent.id : null,
          x: parent ? parent.x : null,
          y: parent ? parent.y + NODE_H + GAP_Y : null,
        };
        if (parent) {
          var sibs = nodes.filter(function (n) {
            return n.parent === parent.id;
          });
          node.x = parent.x + sibs.length * (NODE_W + GAP_X) - (sibs.length ? 0 : 0);
        }
        nodes.push(node);
        layout(nodes);
        selected = node.id;
        input.value = '';
        commit(parent ? 'Step added under “' + parent.label + '”.' : 'Step added.');
      });
      var undoBtn = tool('Undo', function () {
        restore(undoStack, redoStack, 'Undone.');
      });
      var redoBtn = tool('Redo', function () {
        restore(redoStack, undoStack, 'Redone.');
      });
      tool('−', function () {
        zoom(1 / 1.25);
      }, 'Zoom out');
      tool('+', function () {
        zoom(1.25);
      }, 'Zoom in');
      tool('Fit', function () {
        fit();
      }, 'Fit the chart in view');
      tool('Export SVG', exportSvg);
      tool('Copy outline', copyOutline);
      section.append(bar);
      var input = el('input', 'ws-field');
      input.type = 'text';
      input.maxLength = MAX_LABEL;
      input.placeholder = 'Name for the next step (optional)';
      input.setAttribute('aria-label', 'Name for the next step');
      input.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault();
        addBtn.click();
      });
      input.dir = 'auto';
      section.append(input);

      var canvas = svg('svg', { class: 'pflow-canvas', role: 'group', tabindex: '0' });
      canvas.setAttribute('aria-label', 'Flowchart canvas. Drag boxes to move them. Arrow keys move the selected box.');
      var defs = svg('defs');
      var marker = svg('marker', { id: 'pflowArrow', viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' });
      marker.append(svg('path', { d: 'M0 0 10 5 0 10z', fill: 'currentColor' }));
      defs.append(marker);
      var world = svg('g', { class: 'pflow-world' });
      var edgeLayer = svg('g'),
        nodeLayer = svg('g');
      world.append(edgeLayer, nodeLayer);
      canvas.append(defs, world);
      var frame = el('div', 'pflow-frame');
      frame.append(canvas);
      section.append(frame);

      function applyView() {
        world.setAttribute('transform', 'translate(' + -view.x * view.k + ' ' + -view.y * view.k + ') scale(' + view.k + ')');
      }
      function zoom(factor, cx, cy) {
        var rect = canvas.getBoundingClientRect();
        cx = cx == null ? rect.width / 2 : cx;
        cy = cy == null ? rect.height / 2 : cy;
        var k = Math.max(Math.min(0.3, view.k), Math.min(2.5, view.k * factor)); // a big chart may have been fitted smaller than 0.3
        // keep the point under the cursor fixed while zooming
        view.x += cx / view.k - cx / k;
        view.y += cy / view.k - cy / k;
        view.k = k;
        applyView();
      }
      function fit() {
        if (!nodes.length) {
          view = { x: -20, y: -20, k: 1 };
          return applyView();
        }
        var rect = canvas.getBoundingClientRect();
        var minX = Math.min.apply(null, nodes.map(function (n) { return n.x; })),
          maxX = Math.max.apply(null, nodes.map(function (n) { return n.x + NODE_W; })),
          minY = Math.min.apply(null, nodes.map(function (n) { return n.y; })),
          maxY = Math.max.apply(null, nodes.map(function (n) { return n.y + NODE_H; }));
        var k = Math.max(0.05, Math.min(1.2, Math.min((rect.width - 40) / (maxX - minX), (rect.height - 40) / (maxY - minY))));
        view.k = k;
        view.x = minX - (rect.width / k - (maxX - minX)) / 2;
        view.y = minY - (rect.height / k - (maxY - minY)) / 2;
        applyView();
      }
      // wheel zoom needs ctrl (or a pinch) so the page can still scroll past the chart
      canvas.addEventListener(
        'wheel',
        function (e) {
          if (!e.ctrlKey && !e.metaKey) return;
          e.preventDefault();
          var r = canvas.getBoundingClientRect();
          zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - r.left, e.clientY - r.top);
        },
        { passive: false }
      );

      var drag = null;
      canvas.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        var g = e.target.closest && e.target.closest('[data-node]');
        if (g) {
          select(g.dataset.node, false);
          var n = byId(g.dataset.node);
          drag = { type: 'node', id: n.id, sx: e.clientX, sy: e.clientY, ox: n.x, oy: n.y, moved: false };
        } else {
          drag = { type: 'pan', sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y };
        }
        canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener('pointermove', function (e) {
        if (!drag) return;
        var dx = (e.clientX - drag.sx) / view.k,
          dy = (e.clientY - drag.sy) / view.k;
        if (drag.type === 'pan') {
          view.x = drag.ox - dx;
          view.y = drag.oy - dy;
          applyView();
          return;
        }
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
        if (!drag.moved) {
          remember();
          drag.moved = true;
        }
        var n = byId(drag.id);
        n.x = Math.round(drag.ox + dx);
        n.y = Math.round(drag.oy + dy);
        drawGraph();
      });
      function endDrag() {
        if (drag && drag.type === 'node' && drag.moved) persist();
        drag = null;
      }
      canvas.addEventListener('pointerup', endDrag);
      canvas.addEventListener('pointercancel', endDrag);
      canvas.addEventListener('keydown', function (e) {
        var n = selected && byId(selected);
        if (!n) return;
        var step = e.shiftKey ? 40 : 10,
          moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (moves[e.key]) {
          e.preventDefault();
          remember();
          n.x += moves[e.key][0];
          n.y += moves[e.key][1];
          commit();
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          if (e.target.tagName === 'INPUT') return;
          e.preventDefault();
          removeNode(n);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          label.focus();
        }
      });

      // inspector: the way to edit a selected step without dragging
      var inspector = el('div', 'pflow-inspector');
      var label = el('input', 'ws-field');
      label.type = 'text';
      label.maxLength = MAX_LABEL;
      label.setAttribute('aria-label', 'Step name');
      var parentSel = el('select', 'ws-field');
      parentSel.setAttribute('aria-label', 'Comes after');
      var preview = el('p', 'pflow-preview');
      preview.dir = 'auto';
      var actions = el('div', 'ws-toolbar');
      function act(text, fn) {
        var b = el('button', 'ws-btn', text);
        b.type = 'button';
        b.onclick = fn;
        actions.append(b);
        return b;
      }
      var linkBtn = act('Link to this passage', function () {
        var n = byId(selected),
          i = opts.current();
        if (!n || !Number.isSafeInteger(i) || i < 0) return;
        remember();
        n.segment = i;
        commit('Linked to the passage you are on.');
      });
      var openBtn = act('Open passage', function () {
        var n = byId(selected);
        if (n && n.segment != null) opts.open(n.segment);
      });
      act('Remove step', function () {
        var n = byId(selected);
        if (n) removeNode(n);
      });
      var l1 = el('label', 'ws-label', 'Step name');
      l1.append(label);
      var l2 = el('label', 'ws-label', 'Comes after');
      l2.append(parentSel);
      label.dir = 'auto';
      var roleLabel = el('label', 'ws-label', 'Role in the argument');
      var role = el('select', 'ws-field');
      role.setAttribute('aria-label', 'Role in the argument');
      [''].concat(roles).forEach(function (name) {
        var option = el('option', null, name || 'No role');
        option.value = name;
        role.append(option);
      });
      role.onchange = function () {
        var n = byId(selected);
        if (!n || n.role === role.value) return;
        remember();
        n.role = roleOf(role.value);
        commit('Role updated.');
      };
      roleLabel.append(role);
      inspector.append(l1, l2, roleLabel, preview, actions);
      section.append(inspector, status, warning);
      // typing renames the box where it stands; nothing is redrawn, so focus and a drag in progress are not disturbed
      var labelBefore = null;
      function boxFor(id) {
        return Array.from(nodeLayer.children).find(function (g) { return g.dataset.node === id; });
      }
      function renderLabel(n) {
        var g = boxFor(n.id);
        if (!g) return;
        var t = g.querySelector('text');
        t.replaceChildren();
        var lines = wrapLabel(caption(n), 20);
        t.setAttribute('y', lines.length > 1 ? 22 : 31);
        lines.forEach(function (ln, i) {
          var s = svg('tspan', { x: NODE_W / 2, dy: i ? 16 : 0 });
          s.textContent = ln;
          t.append(s);
        });
        g.setAttribute('aria-label', 'Step: ' + caption(n) + (n.segment != null ? ', linked to a passage' : ''));
      }
      label.onfocus = function () {
        labelBefore = snapshot();
      };
      label.oninput = function () {
        var n = byId(selected);
        if (!n) return;
        n.label = label.value.slice(0, MAX_LABEL) || 'Step';
        renderLabel(n);
      };
      label.onchange = function () {
        var n = byId(selected);
        if (!n) return;
        n.label = label.value.trim().slice(0, MAX_LABEL) || 'Step';
        if (labelBefore && labelBefore !== snapshot()) {
          undoStack.push(labelBefore);
          if (undoStack.length > 100) undoStack.shift();
          redoStack = [];
        }
        labelBefore = null;
        renderLabel(n);
        persist();
        drawInspector();
      };
      parentSel.onchange = function () {
        var n = byId(selected);
        if (!n) return;
        remember();
        n.parent = parentSel.value || null;
        commit(n.parent ? 'Connected.' : 'Now a starting step.');
      };

      function removeNode(n) {
        remember();
        // children move up to the removed step's own parent so nothing is orphaned
        nodes.forEach(function (x) {
          if (x.parent === n.id) x.parent = n.parent;
        });
        nodes = nodes.filter(function (x) {
          return x !== n;
        });
        selected = null;
        commit('Step removed.');
      }
      function select(id, focus) {
        selected = id;
        drawInspector();
        drawGraph();
        if (focus) {
          var g = boxFor(id);
          if (g) g.focus();
        }
      }

      function drawGraph() {
        // a redraw replaces every box; keep the keyboard on the one that had it
        var focused = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.node;
        edgeLayer.replaceChildren();
        nodeLayer.replaceChildren();
        nodes.forEach(function (n) {
          var p = n.parent && byId(n.parent);
          if (!p) return;
          var x1 = p.x + NODE_W / 2,
            y1 = p.y + NODE_H,
            x2 = n.x + NODE_W / 2,
            y2 = n.y,
            my = (y1 + y2) / 2;
          edgeLayer.append(
            svg('path', {
              class: 'pflow-edge',
              d: 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + my + ' ' + x2 + ' ' + my + ' ' + x2 + ' ' + (y2 - 2),
              'marker-end': 'url(#pflowArrow)',
            })
          );
        });
        nodes.forEach(function (n) {
          var g = svg('g', {
            class: 'pflow-node' + (n.id === selected ? ' is-selected' : ''),
            'data-node': n.id,
            transform: 'translate(' + n.x + ' ' + n.y + ')',
            tabindex: '0',
            role: 'button',
            'aria-label': 'Step: ' + caption(n) + (n.segment != null ? ', linked to a passage' : ''),
            'aria-pressed': String(n.id === selected),
          });
          g.append(svg('rect', { width: NODE_W, height: NODE_H, rx: 6 }));
          var lines = wrapLabel(caption(n), 20);
          var t = svg('text', { x: NODE_W / 2, y: lines.length > 1 ? 22 : 31, 'text-anchor': 'middle' });
          lines.forEach(function (ln, i) {
            var s = svg('tspan', { x: NODE_W / 2, dy: i ? 16 : 0 });
            s.textContent = ln;
            t.append(s);
          });
          g.append(t);
          if (n.segment != null) g.append(svg('circle', { cx: NODE_W - 10, cy: 10, r: 3.5, class: 'pflow-link' }));
          g.addEventListener('focus', function () {
            if (selected !== n.id && !drag) {
              selected = n.id;
              drawInspector();
              nodeLayer.querySelectorAll('.pflow-node').forEach(function (x) {
                x.classList.toggle('is-selected', x.dataset.node === n.id);
                x.setAttribute('aria-pressed', String(x.dataset.node === n.id));
              });
            }
          });
          nodeLayer.append(g);
        });
        if (focused) {
          var again = boxFor(focused);
          if (again) again.focus({ preventScroll: true });
        }
        applyView();
      }
      function drawInspector() {
        var n = selected && byId(selected);
        inspector.hidden = !n;
        undoBtn.disabled = !undoStack.length;
        redoBtn.disabled = !redoStack.length;
        if (!n) return;
        label.value = n.label;
        role.value = n.role;
        parentSel.replaceChildren();
        var none = el('option', null, 'Nothing: a starting step');
        none.value = '';
        parentSel.append(none);
        var blocked = descendants(n.id);
        nodes.forEach(function (x) {
          if (blocked[x.id]) return;
          var o = el('option', null, x.label);
          o.value = x.id;
          parentSel.append(o);
        });
        parentSel.value = n.parent || '';
        preview.textContent = n.segment != null ? opts.text(n.segment) || '(that passage is empty)' : 'Not linked to a passage.';
        openBtn.disabled = n.segment == null;
        var cur = opts.current();
        linkBtn.disabled = !(Number.isSafeInteger(cur) && cur >= 0);
      }
      function draw() {
        drawGraph();
        drawInspector();
        if (!nodes.length) {
          status.textContent = status.textContent || (opts.linksToPassage === false ? 'No steps yet. Type a name and choose “Add a step”.' : 'No steps yet. Move to a passage and choose “Add this passage”.');
        }
      }

      function download(name, type, text) {
        var url = URL.createObjectURL(new Blob([text], { type: type }));
        var a = el('a');
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(function () {
          URL.revokeObjectURL(url);
        }, 1000);
      }
      function exportSvg() {
        if (!nodes.length) {
          status.textContent = 'Nothing to export yet.';
          return;
        }
        var minX = Math.min.apply(null, nodes.map(function (n) { return n.x; })) - 20,
          minY = Math.min.apply(null, nodes.map(function (n) { return n.y; })) - 20,
          maxX = Math.max.apply(null, nodes.map(function (n) { return n.x + NODE_W; })) + 20,
          maxY = Math.max.apply(null, nodes.map(function (n) { return n.y + NODE_H; })) + 20;
        var copy = svg('svg', { xmlns: NS, viewBox: minX + ' ' + minY + ' ' + (maxX - minX) + ' ' + (maxY - minY), width: maxX - minX, height: maxY - minY, 'font-family': 'system-ui, sans-serif', 'font-size': '14' });
        var title = svg('title');
        title.textContent = 'Personal argument map · Not rabbi-reviewed';
        copy.append(title);
        copy.append(svg('rect', { x: minX, y: minY, width: maxX - minX, height: maxY - minY, fill: '#fff' }));
        var d = svg('defs'),
          m = marker.cloneNode(true);
        m.querySelector('path').setAttribute('fill', '#2a4f7a');
        d.append(m);
        copy.append(d);
        nodes.forEach(function (n) {
          var p = n.parent && byId(n.parent);
          if (!p) return;
          var x1 = p.x + NODE_W / 2, y1 = p.y + NODE_H, x2 = n.x + NODE_W / 2, y2 = n.y, my = (y1 + y2) / 2;
          copy.append(svg('path', { d: 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + my + ' ' + x2 + ' ' + my + ' ' + x2 + ' ' + (y2 - 2), fill: 'none', stroke: '#2a4f7a', 'stroke-width': '1.6', 'marker-end': 'url(#pflowArrow)' }));
        });
        nodes.forEach(function (n) {
          copy.append(svg('rect', { x: n.x, y: n.y, width: NODE_W, height: NODE_H, rx: 6, fill: '#e6edf8', stroke: '#2a4f7a' }));
          var lines = wrapLabel(caption(n), 20);
          var t = svg('text', { x: n.x + NODE_W / 2, y: n.y + (lines.length > 1 ? 22 : 31), 'text-anchor': 'middle', fill: '#10243c' });
          lines.forEach(function (ln, i) {
            var s = svg('tspan', { x: n.x + NODE_W / 2, dy: i ? 16 : 0 });
            s.textContent = ln;
            t.append(s);
          });
          copy.append(t);
        });
        download('iyun-flowchart.svg', 'image/svg+xml', '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(copy));
        status.textContent = 'Saved as an SVG file.';
      }
      function outlineText() {
        var lines = [];
        (function walk(parent, depth) {
          nodes
            .filter(function (n) {
              return n.parent === parent;
            })
            .forEach(function (n) {
              lines.push('  '.repeat(depth) + '- ' + caption(n));
              walk(n.id, depth + 1);
            });
        })(null, 0);
        if (lines.length && nodes.some(function (n) { return n.role; }))
          lines.unshift('Personal argument map · Not rabbi-reviewed');
        return lines.join('\n');
      }
      function copyOutline() {
        var text = outlineText();
        if (!text) {
          status.textContent = 'Nothing to copy yet.';
          return;
        }
        (navigator.clipboard && navigator.clipboard.writeText
          ? navigator.clipboard.writeText(text)
          : Promise.reject()
        ).then(
          function () {
            status.textContent = 'Outline copied.';
          },
          function () {
            download('iyun-flowchart.txt', 'text/plain', text);
            status.textContent = 'Saved the outline as a text file.';
          }
        );
      }

      draw();
      // fit once the panel has a real size (it is hidden while closed)
      requestAnimationFrame(function () {
        if (nodes.length) fit();
      });
      return {
        refresh: drawInspector, // the reader moved: re-check the "link to this passage" button
        ref: ref,
        canRemove: function () {
          return !!currentStore() && warning.hidden;
        },
        steps: function () {
          return nodes.length;
        },
      };
    },
  };
})();
