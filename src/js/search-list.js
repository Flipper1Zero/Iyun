// makes a search box + its results work from the keyboard box becomes a combobox + the results a listbox, so arrows move through the hits and enter opens one while focus stays in the box exposed as window.IYUN_SEARCH_LIST
(function () {
  'use strict';
  var count = 0;
  function attach(input, list, options) {
    options = options || {};
    var active = -1;
    list.id = list.id || 'search-list-' + ++count;
    list.setAttribute('role', 'listbox');
    if (options.label) list.setAttribute('aria-label', options.label);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('aria-expanded', 'false');

    function items() {
      return Array.prototype.slice.call(list.querySelectorAll('[role="option"]'));
    }
    function select(i, scroll) {
      var all = items();
      active = all.length ? Math.max(-1, Math.min(all.length - 1, i)) : -1;
      all.forEach(function (item, n) {
        item.setAttribute('aria-selected', n === active ? 'true' : 'false');
        item.classList.toggle('active', n === active);
      });
      if (active >= 0) {
        input.setAttribute('aria-activedescendant', all[active].id);
        if (scroll !== false) all[active].scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    }
    // call after the results change, every option gets an id + nothing is selected yet
    function refresh() {
      var all = items();
      all.forEach(function (item, n) {
        if (!item.id) item.id = list.id + '-' + n + '-' + count++;
        item.tabIndex = -1;
      });
      input.setAttribute('aria-expanded', all.length ? 'true' : 'false');
      // keep the same hit selected when more results are added, above it or under it
      var same = active < 0 ? -1 : all.findIndex(function (item) { return item.getAttribute('aria-selected') === 'true'; });
      select(same >= 0 ? same : Math.min(active, all.length - 1), false);
    }
    function reset() {
      active = -1;
      refresh();
    }
    function pick(item) {
      if (options.onPick) options.onPick(item);
      else item.click();
    }
    input.addEventListener('keydown', function (e) {
      var all = items();
      if (e.key === 'ArrowDown' && all.length) {
        e.preventDefault();
        select(active + 1 >= all.length ? 0 : active + 1);
      } else if (e.key === 'ArrowUp' && all.length) {
        e.preventDefault();
        select(active <= 0 ? all.length - 1 : active - 1);
      } else if (e.key === 'Enter' && all.length) {
        e.preventDefault();
        pick(all[Math.max(0, active)]);
      }
    });
    // typing starts a new search so the old selection doesnt mean anything anymore
    input.addEventListener('input', function () {
      active = -1;
      input.removeAttribute('aria-activedescendant');
    });
    list.addEventListener('mousemove', function (e) {
      var item = e.target.closest('[role="option"]');
      if (item) select(items().indexOf(item), false);
    });
    return { refresh: refresh, reset: reset, select: select, items: items };
  }
  window.IYUN_SEARCH_LIST = { attach: attach };
})();
