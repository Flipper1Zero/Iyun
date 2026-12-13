// request limits kept in d1 (fnd-02), each check is one statement that counts and inserts together, so two requests arriving at the same moment cannot both slip under the limit
import budget from './ai-budget.js';
const DAY = 86400e3;

// only the over flag of reserve b/c most callers just need refuse or allow, who replaces the client ip as the counting key
export async function reserve(env, req, scope, max, windowMs, who) {
  const key = scope + ':' + (who || req.headers.get('cf-connecting-ip') || 'local'),
    now = Date.now();
  // this key's old rows go now so the count below only sees the window, other keys are left to the sweep below
  await env.DB.prepare('DELETE FROM attempts WHERE key=? AND ts<?')
    .bind(key, now - windowMs)
    .run();
  // sweep rows nobody can still need, the longest window used anywhere is the daily ai budget, so keep a day and an hour
  if (Math.random() < 0.02)
    await env.DB.prepare('DELETE FROM attempts WHERE ts<?')
      .bind(now - DAY - 3600e3)
      .run();
  const r = await env.DB.prepare(
    'INSERT INTO attempts(key,ts) SELECT ?1,?2 WHERE (SELECT COUNT(*) FROM attempts WHERE key=?1 AND ts>?3)<?4'
  )
    .bind(key, now, now - windowMs, max)
    .run();
  return { over: !r.meta || r.meta.changes === 0, id: r.meta?.last_row_id, key };
}
export async function limited(env, req, scope, max = 12, windowMs = 60000, who) {
  return (await reserve(env, req, scope, max, windowMs, who)).over;
}
// ai calls cost money, three gates, all counted before the provider is called: the person hourly allowance, the site daily allowance (both request counts) and the month money budget (worst-case cost), returns { refused: {status,message} } or { settle(actualMicro) }, call settle with the real cost (or null to keep the reservation) after the call, and settle(0) if the call never reached the provider
export async function reserveAi(env, req, userId, inputChars = 13000) {
  const l = budget.limits((k) => env[k]);
  if (!budget.enabled(l))
    return { refused: { status: 503, message: 'The AI helper is turned off on this server.' } };
  const held = [];
  const giveBack = async () => {
    for (const id of held)
      await env.DB.prepare('DELETE FROM attempts WHERE rowid=?').bind(id).run();
  };
  try {
    const u = await reserve(env, req, 'ai', l.perUser, 3600e3, userId);
    if (u.over)
      return {
        refused: {
          status: 429,
          message: 'You have asked a lot of questions this hour. Try again in a little while.',
        },
      };
    held.push(u.id);
    const g = await reserve(env, req, 'ai-site', l.perDay, DAY, 'all');
    if (g.over) {
      await giveBack();
      return {
        refused: {
          status: 503,
          message: 'The AI helper has reached its limit for today. Search and reading still work.',
        },
      };
    }
    held.push(g.id);
    let est = 0;
    const month = budget.monthKey();
    if (l.capMicro !== null) {
      est = budget.estimateMicro(l, inputChars);
      await env.DB.prepare('INSERT OR IGNORE INTO ai_spend(month,micro) VALUES(?,0)')
        .bind(month)
        .run();
      const r = await env.DB.prepare(
        'UPDATE ai_spend SET micro=micro+?1 WHERE month=?2 AND micro+?1<=?3'
      )
        .bind(est, month, l.capMicro)
        .run();
      if (!r.meta || r.meta.changes === 0) {
        await giveBack();
        return {
          refused: {
            status: 503,
            message:
              'The AI helper has reached its budget for this month. Search and reading still work.',
          },
        };
      }
    }
    return {
      est,
      async settle(actual) {
        if (l.capMicro === null || actual == null) return;
        await env.DB.prepare('UPDATE ai_spend SET micro=MAX(0,micro+?) WHERE month=?')
          .bind(actual - est, month)
          .run()
          .catch(() => {});
      },
    };
  } catch {
    // if the counters cannot be read the money cannot be counted, so no call is made
    await giveBack().catch(() => {});
    return { refused: { status: 503, message: 'The AI helper is unavailable right now.' } };
  }
}
export const aiEnabled = (env) =>
  !!env.OPENAI_API_KEY && budget.enabled(budget.limits((k) => env[k]));
