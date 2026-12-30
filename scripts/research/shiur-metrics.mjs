// synthetic trials only, no file, provider or recording access
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next.push(
        Math.min(prev[j] + 1, next[j - 1] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1]))
      );
    }
    prev = next;
  }
  return prev[b.length];
}

function words(value) {
  if (typeof value !== 'string' || value.length > 2048) throw Error('Invalid synthetic cue');
  return value.normalize('NFC').split(/\s+/u).filter(Boolean);
}

// keep language and anonymous speaker slots separate, aggregate the counts before computing rates
export function transcriptScores(cues) {
  const groups = new Map();
  for (const { language, speaker, reference, hypothesis } of cues) {
    if (!['en', 'he', 'arc'].includes(language) || !Number.isSafeInteger(speaker) || speaker < 1)
      throw Error('Invalid language or speaker slot');
    const key = language + '/' + speaker;
    const row = groups.get(key) || {
      language,
      speaker,
      words: 0,
      characters: 0,
      wordErrors: 0,
      characterErrors: 0,
    };
    const a = words(reference), b = words(hypothesis);
    const x = [...a.join('')], y = [...b.join('')];
    row.words += a.length;
    row.characters += x.length;
    row.wordErrors += distance(a, b);
    row.characterErrors += distance(x, y);
    groups.set(key, row);
  }
  return [...groups.values()].map((row) => ({
    ...row,
    wer: row.words ? row.wordErrors / row.words : null,
    cer: row.characters ? row.characterErrors / row.characters : null,
  }));
}

function validate(point) {
  if (!point || !Number.isFinite(point.time) || point.time < 0 ||
      typeof point.page !== 'string' || !point.page.trim() ||
      !Number.isSafeInteger(point.segment) || point.segment < 0)
    throw Error('Invalid evaluation point');
}

// the caller pairs by trial id, matching by location would hide wrong-page predictions
export function locationScores(pairs) {
  let assigned = 0, wrongPage = 0, wrongSegment = 0, missed = 0;
  const errors = [];
  for (const { expected, actual } of pairs) {
    validate(expected);
    if (actual == null) {
      missed++;
      continue;
    }
    validate(actual);
    assigned++;
    if (actual.page !== expected.page) wrongPage++;
    else if (actual.segment !== expected.segment) wrongSegment++;
    else errors.push(Math.abs(expected.time - actual.time));
  }
  errors.sort((a, b) => a - b);
  const total = assigned + missed;
  return {
    total,
    assigned,
    missed,
    wrongPage,
    wrongSegment,
    timed: errors.length,
    coverage: total ? assigned / total : null,
    wrongPageRate: assigned ? wrongPage / assigned : null,
    wrongSegmentRate: assigned > wrongPage ? wrongSegment / (assigned - wrongPage) : null,
    meanSeconds: errors.length ? errors.reduce((a, b) => a + b, 0) / errors.length : null,
    p95Seconds: errors.length ? errors[Math.ceil(errors.length * 0.95) - 1] : null,
  };
}
