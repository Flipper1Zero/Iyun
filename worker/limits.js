// request limits kept in D1 (FND-02). Each check is ONE statement that counts and inserts together, so two requests arriving at the same moment cannot both slip under the limit.
const DAY = 86400e3;

// true when the caller is over the limit; `who` counts by something other than the client ip. Returns { over, id } internally via reserve().
export async function reserve(env, req, scope, max, windowMs, who) {
  const key = scope + ':' + (who || req.headers.get('cf-connecting-ip') || 'local'),
    now = Date.now();
  // expire this key's own old rows, other keys are cleaned by the sweep below
  await env.DB.prepare('DELETE FROM attempts WHERE key=? AND ts<?')
    .bind(key, now - windowMs)
    .run();
  // sweep rows nobody can still need: the longest window used anywhere is the daily AI budget, so keep a day and an hour
  if (Math.random() < 0.02)
    await env.DB.prepare('DELETE FROM attempts WHERE ts<?')
      .bind(now - DAY - 3600e3)
      .run();
  const r = await env.DB.prepare(
    'INSERT INTO attempts(key,ts) SELECT ?1,?2 WHERE (SELECT COUNT(*) FROM attempts WHERE key=?1 AND ts>?3)<?4',
  )
    .bind(key, now, now - windowMs, max)
    .run();
  return { over: !r.meta || r.meta.changes === 0, id: r.meta?.last_row_id, key };
}
export async function limited(env, req, scope, max = 12, windowMs = 60000, who) {
  return (await reserve(env, req, scope, max, windowMs, who)).over;
}
// AI calls cost money: each signed-in user has an hourly allowance AND the whole site has a daily one. Numbers come from the environment, the defaults are deliberately small and must be approved before raising. Returns null when allowed, otherwise { status, message }.
export async function reserveAi(env, req, userId) {
  const perUser = Math.max(0, parseInt(env.AI_USER_PER_HOUR, 10) || 20),
    perDay = Math.max(0, parseInt(env.AI_SITE_PER_DAY, 10) || 300);
  try {
    const u = await reserve(env, req, 'ai', perUser, 3600e3, userId);
    if (u.over) return { status: 429, message: 'You have asked a lot of questions this hour. Try again in a little while.' };
    const g = await reserve(env, req, 'ai-site', perDay, DAY, 'all');
    if (g.over) {
      // give the person's slot back, the call is not going to happen
      if (u.id != null) await env.DB.prepare('DELETE FROM attempts WHERE rowid=?').bind(u.id).run();
      return { status: 503, message: 'The AI helper has reached its limit for today. Search and reading still work.' };
    }
    return null;
  } catch {
    // if the counter cannot be read the money cannot be counted, so no call is made
    return { status: 503, message: 'The AI helper is unavailable right now.' };
  }
}
