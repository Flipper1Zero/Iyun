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
  function validBlocks(blocks) {
    return Array.isArray(blocks) && blocks.every(function (b) {
      return b && typeof b === 'object' && !Array.isArray(b) &&
        (b.type === 'passage' || b.type === 'note');
    });
  }
  function readStatus() {
    if (!store) return { ok: false, raw: null, blocks: [] };
    var raw = null;
    try {
      raw = store.getItem(DRAFT_KEY);
      if (raw == null) return { ok: true, raw: null, blocks: [] };
      var blocks = JSON.parse(raw);
      if (validBlocks(blocks)) return { ok: true, raw: raw, blocks: blocks };
    } catch (e) {}
    return { ok: false, raw: raw, blocks: [] };
  }
  function readDraft() {
    return readStatus().blocks;
  }
  // base is the draft as the caller last read or wrote it: when another tab has changed the stored draft since, both tabs' blocks are kept (item-merge.js), a draft that two devices filled past the limit can still be edited down, it just cannot grow
  function writeDraft(blocks, base) {
    var status = readStatus(), items = root.IYUN_ITEMS;
    if (!store || !validBlocks(blocks) || !status.ok || (blocks.length > MAX_BLOCKS && blocks.length > status.blocks.length)) return false;
    if (base && items) blocks = items.merge(DRAFT_KEY, status.blocks, blocks, items.slim(DRAFT_KEY, base), { mine: true }).value;
    try {
      if (items && items.save) items.save(DRAFT_KEY, JSON.stringify(blocks));
      else store.setItem(DRAFT_KEY, JSON.stringify(blocks));
      return true;
    } catch (e) {
      return false;
    }
  }
  function clearDamaged(expectedRaw) {
    var status = readStatus();
    if (!store || status.ok || status.raw == null || status.raw !== expectedRaw) return false;
    try {
      store.setItem(DRAFT_KEY, '[]');
      return true;
    } catch (e) {
      return false;
    }
  }
  // reject the whole selection before the editor or either server can clip the source or attribution
  function passageError(block) {
    if (String(block.ref || '').length > 160 || String(block.url || '').length > 400 ||
        String(block.license || '').length > 240)
      return 'The source link, reference or credit is too long to keep intact. Nothing was added.';
    if (String(block.he || '').length > 4000 || String(block.en || '').length > 4000)
      return 'The passage is too long to keep intact. Select a shorter passage in the reader.';
    return '';
  }
  function addPassage(block) {
    if (!block || block.type !== 'passage') return { ok: false, error: 'invalid' };
    if (!block.ref || (!block.he && !block.en)) return { ok: false, error: 'empty' };
    var status = readStatus();
    if (!status.ok) return { ok: false, error: status.raw == null ? 'storage' : 'damaged' };
    var draft = status.blocks;
    var entry = {
      type: 'passage',
      ref: String(block.ref),
      he: String(block.he || ''),
      en: String(block.en || ''),
      url: block.url && /^(book|gemara)\.html\?/.test(block.url) ? block.url : '',
      license: String(block.license || ''),
    };
    var message = passageError(entry);
    if (message) return { ok: false, error: 'too-long', message: message };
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
  // A multi-block import is all-or-nothing. No truncation or eviction.
  function addNotes(notes) {
    if (!Array.isArray(notes) || !notes.length || notes.some(function (text) {
      return typeof text !== 'string' || !text.trim() || text.length > 4000;
    })) return {ok:false,error:'invalid'};
    var status = readStatus();
    if (!status.ok) return {ok:false,error:status.raw == null ? 'storage' : 'damaged'};
    var draft = status.blocks;
    if (draft.some(function (b, i) {
      return notes.every(function (text,j) {
        var n = draft[i+j];
        return n && n.type === 'note' && n.text === text;
      });
    })) return {ok:false,error:'duplicate',count:draft.length};
    if (draft.length + notes.length > MAX_BLOCKS) return {ok:false,error:'full'};
    var blocks = draft.concat(notes.map(function (text) { return {type:'note',text:text}; }));
    return writeDraft(blocks) ? {ok:true,count:blocks.length} : {ok:false,error:'storage'};
  }
  // compare every supplied field with the selected edition, never treat a matching title as evidence for a quotation
  function checkPassage(block, candidate, words) {
    if (!candidate || !candidate.url || candidate.url !== block.url)
      return 'The saved link is missing or differs from the resolved reference. Check the reader.';
    if (!block.he && !block.en) return 'Reference only. There is no quotation to check.';
    if (!candidate.verified || !candidate.edition || !words)
      return 'Open this page in the reader to check the exact passage.';
    if ((block.he && block.he !== words.he) || (block.en && block.en !== words.en))
      return 'The wording differs or covers only part of the passage. Compare it in the reader.';
    if (words.incomplete || !block.license || block.license !== words.license || /license not stated/i.test(block.license))
      return 'The words match. Source credit is missing, incomplete or different.';
    return 'The saved words, link and credit match the displayed edition. Check permissions separately.';
  }
  root.IYUN_SHEET_DRAFT = {
    passageError: passageError,
    checkPassage: checkPassage,
    key: DRAFT_KEY,
    maxBlocks: MAX_BLOCKS,
    read: readDraft,
    readStatus: readStatus,
    clearDamaged: clearDamaged,
    write: writeDraft,
    addPassage: addPassage,
    addNotes: addNotes,
  };
})(typeof window !== 'undefined' ? window : globalThis);
