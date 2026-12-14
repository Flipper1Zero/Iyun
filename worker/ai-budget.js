// ai spending rules shared by server.js and worker/limits.js (fnd-02), two different kinds of limit live here and must not be confused, request limits (per user per hour, site per day) say how many calls are allowed, they only bound cost indirectly, the money budget (monthly cap) reserves the worst-case cost before each call from the size of the input and the configured prices, then corrects it from the provider reported token usage, b/c prices are settings and not facts, so check them against the provider current price list before relying on the cap, a limit set to 0 means off, no call is made, and a missing or invalid value falls back to the default
(function () {
  'use strict';
  var DEFAULTS = { perUser: 10, perDay: 200, priceIn: 0.4, priceOut: 1.6 }; // gpt-4.1-mini list prices in usd per million tokens, used only for estimates
  var MAX_OUTPUT_TOKENS = 700;
  // '0' is a real value, undefined, empty and junk are not
  function num(v, fallback) {
    if (v === undefined || v === null || String(v).trim() === '') return fallback;
    var n = Number(v);
    return isFinite(n) && n >= 0 ? n : fallback;
  }
  // a price of 0 would make every estimate 0 and switch the money cap off, so it is not accepted
  function positive(v, fallback) {
    var n = num(v, fallback);
    return n > 0 ? n : fallback;
  }
  function limits(get) {
    // a money cap that is set but not a plain non-negative number (5usd, $5, Infinity) must not silently mean no cap, so it turns the helper off until it is fixed
    var rawCap = get('AI_MONTHLY_USD_CAP'),
      capSet = !(rawCap === undefined || rawCap === null || String(rawCap).trim() === ''),
      cap = !capSet ? null : /^\d+(\.\d+)?$/.test(String(rawCap).trim()) ? Number(rawCap) : 0,
      capMicro = cap === null ? null : Math.round(cap * 1e6);
    // an out of range cap must turn the helper off rather than allow spending without a usable limit
    if (capMicro !== null && !Number.isSafeInteger(capMicro)) capMicro = 0;
    return {
      perUser: Math.floor(num(get('AI_USER_PER_HOUR'), DEFAULTS.perUser)),
      perDay: Math.floor(num(get('AI_SITE_PER_DAY'), DEFAULTS.perDay)),
      // null = no money cap configured (request limits still apply), 0 = ai off
      capMicro: capMicro,
      priceIn: positive(get('AI_PRICE_IN_USD_PER_MTOK'), DEFAULTS.priceIn),
      priceOut: positive(get('AI_PRICE_OUT_USD_PER_MTOK'), DEFAULTS.priceOut),
    };
  }
  // any limit at 0 turns the helper off
  function enabled(l) {
    return l.perUser > 0 && l.perDay > 0 && l.capMicro !== 0;
  }
  // 1 usd = 1e6 micro-dollars, price (usd per 1m tokens) times tokens gives micro-dollars exactly
  function estimateMicro(l, inputChars) {
    // worst case, one token per character (hebrew is token-hungry) plus the fixed instructions and the full output allowance
    return Math.ceil((Number(inputChars) + 300) * l.priceIn + MAX_OUTPUT_TOKENS * l.priceOut);
  }
  function actualMicro(l, usage) {
    // a malformed usage report must keep the reservation, b/c treating missing or negative tokens as a refund can let more calls through the cap
    if (
      !usage ||
      !Number.isSafeInteger(usage.input_tokens) ||
      usage.input_tokens < 0 ||
      !Number.isSafeInteger(usage.output_tokens) ||
      usage.output_tokens < 0
    )
      return null;
    var cost = Math.ceil(usage.input_tokens * l.priceIn + usage.output_tokens * l.priceOut);
    return Number.isSafeInteger(cost) && cost >= 0 ? cost : null;
  }
  function monthKey(now) {
    return new Date(now === undefined ? Date.now() : now).toISOString().slice(0, 7);
  }
  var api = {
    DEFAULTS: DEFAULTS,
    MAX_OUTPUT_TOKENS: MAX_OUTPUT_TOKENS,
    limits: limits,
    enabled: enabled,
    estimateMicro: estimateMicro,
    actualMicro: actualMicro,
    monthKey: monthKey,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (typeof globalThis !== 'undefined') globalThis.IYUN_AI_BUDGET = api;
})();
