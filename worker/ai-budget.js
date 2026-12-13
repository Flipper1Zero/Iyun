// AI spending rules shared by server.js and worker/limits.js (FND-02). Two different kinds of limit live here and must not be confused:
//  - REQUEST limits (per user per hour, site per day): how many calls are allowed. They only bound cost indirectly.
//  - MONEY budget (monthly cap): worst-case cost is reserved BEFORE each call from the size of the input and the configured prices, then corrected from the provider's reported token usage. Prices are settings, not facts: check them against the provider's current price list before relying on the cap.
// A limit set to 0 means "off": no call is made. A missing or invalid value falls back to the default.
(function () {
  'use strict';
  var DEFAULTS = { perUser: 10, perDay: 200, priceIn: 0.4, priceOut: 1.6 }; // gpt-4.1-mini list prices in USD per million tokens, used only for estimates
  var MAX_OUTPUT_TOKENS = 700;
  // "0" is a real value; undefined, "" and junk are not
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
  // get(name) reads a setting (env var)
  function limits(get) {
    // a money cap that is set but not a plain non-negative number (5usd, $5, Infinity) must not silently mean "no cap": it turns the helper off until it is fixed
    var rawCap = get('AI_MONTHLY_USD_CAP'),
      capSet = !(rawCap === undefined || rawCap === null || String(rawCap).trim() === ''),
      cap = !capSet ? null : /^\d+(\.\d+)?$/.test(String(rawCap).trim()) ? Number(rawCap) : 0;
    return {
      perUser: Math.floor(num(get('AI_USER_PER_HOUR'), DEFAULTS.perUser)),
      perDay: Math.floor(num(get('AI_SITE_PER_DAY'), DEFAULTS.perDay)),
      // null = no money cap configured (request limits still apply), 0 = AI off
      capMicro: cap === null ? null : Math.round(cap * 1e6),
      priceIn: positive(get('AI_PRICE_IN_USD_PER_MTOK'), DEFAULTS.priceIn),
      priceOut: positive(get('AI_PRICE_OUT_USD_PER_MTOK'), DEFAULTS.priceOut),
    };
  }
  // any limit at 0 turns the helper off
  function enabled(l) {
    return l.perUser > 0 && l.perDay > 0 && l.capMicro !== 0;
  }
  // 1 USD = 1e6 micro-dollars; price (USD per 1M tokens) x tokens = micro-dollars exactly
  function estimateMicro(l, inputChars) {
    // worst case: one token per character (Hebrew is token-hungry) plus the fixed instructions, and the full output allowance
    return Math.ceil((Number(inputChars) + 300) * l.priceIn + MAX_OUTPUT_TOKENS * l.priceOut);
  }
  function actualMicro(l, usage) {
    if (!usage || !isFinite(usage.input_tokens) || !isFinite(usage.output_tokens)) return null;
    return Math.ceil(usage.input_tokens * l.priceIn + usage.output_tokens * l.priceOut);
  }
  function monthKey(now) {
    return new Date(now === undefined ? Date.now() : now).toISOString().slice(0, 7);
  }
  var api = { DEFAULTS: DEFAULTS, MAX_OUTPUT_TOKENS: MAX_OUTPUT_TOKENS, limits: limits, enabled: enabled, estimateMicro: estimateMicro, actualMicro: actualMicro, monthKey: monthKey };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (typeof globalThis !== 'undefined') globalThis.IYUN_AI_BUDGET = api;
})();
