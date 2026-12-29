// Retry policy for public-source APIs. Respect Retry-After when present and
// otherwise use bounded exponential backoff to avoid amplifying rate limits.
export function isRetryableStatus(status) {
  return status === 429 || (status >= 500 && status <= 599);
}

export function retryDelay(response, attempt) {
  const raw = response?.headers?.get?.('retry-after');
  const seconds = raw == null ? NaN : Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(60_000, Math.ceil(seconds * 1000));
  }
  return Math.min(30_000, 1_500 * 2 ** Math.max(0, attempt));
}
