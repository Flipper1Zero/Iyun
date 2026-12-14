// shared source sheet draft storage (localStorage), used by the daf reader, book reader + notes page
(function (root) {
  'use strict';
  var DRAFT_KEY = 'iyun.sheet.draft';
  var MAX_BLOCKS = 60;
  // reading root.localStorage itself can throw when cookies/storage are blocked
  var store = (function () {
    try {
      return root.localStorage;
    } catch (e) {
      return null;
    }
  })();
  function readDraft() {
    if (!store) return [];
    try {
      return JSON.parse(store.getItem(DRAFT_KEY)) || [];
    } catch (e) {
      return [];
    }
  }
  function writeDraft(blocks) {
    if (!store) return false;
    try {
      store.setItem(DRAFT_KEY, JSON.stringify(blocks.slice(0, MAX_BLOCKS)));
      return true;
    } catch (e) {
      return false;
    }
  }
  function addPassage(block) {
    if (!block || block.type !== 'passage') return { ok: false, error: 'invalid' };
    if (!block.ref || (!block.he && !block.en)) return { ok: false, error: 'empty' };
    var draft = readDraft();
    var entry = {
      type: 'passage',
      ref: String(block.ref).slice(0, 160),
      he: String(block.he || '').slice(0, 4000),
      en: String(block.en || '').slice(0, 4000),
      url: block.url && /^(book|gemara)\.html\?/.test(block.url) ? block.url : '',
      license: String(block.license || '').slice(0, 240),
    };
    // tapping the button twice shouldnt put the same passage in the sheet twice
    var already = draft.some(function (b) {
      return (
        b && b.type === 'passage' && b.ref === entry.ref && b.he === entry.he && b.en === entry.en
      );
    });
    if (already) return { ok: false, error: 'duplicate', count: draft.length };
    if (draft.length >= MAX_BLOCKS) return { ok: false, error: 'full' };
    draft.push(entry);
    if (!writeDraft(draft)) return { ok: false, error: 'storage' };
    return { ok: true, count: draft.length };
  }
  root.IYUN_SHEET_DRAFT = {
    key: DRAFT_KEY,
    maxBlocks: MAX_BLOCKS,
    read: readDraft,
    write: writeDraft,
    addPassage: addPassage,
  };
})(typeof window !== 'undefined' ? window : globalThis);
