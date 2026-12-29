import assert from 'node:assert/strict';
import { isRetryableStatus, retryDelay } from '../../scripts/lib/http-retry.mjs';

assert.equal(isRetryableStatus(429), true);
assert.equal(isRetryableStatus(500), true);
assert.equal(isRetryableStatus(503), true);
assert.equal(isRetryableStatus(404), false);
assert.equal(isRetryableStatus(401), false);
assert.equal(retryDelay(null, 0), 1500);
assert.equal(retryDelay(null, 1), 3000);
assert.equal(retryDelay(null, 4), 24000);
assert.equal(retryDelay(null, 8), 30000);
assert.equal(retryDelay({ headers: { get: () => '7' } }, 0), 7000);
assert.equal(retryDelay({ headers: { get: () => '120' } }, 0), 60000);
assert.equal(retryDelay({ headers: { get: () => null } }, 2), 6000);

console.log('HTTP retry policy: 12 checks passed');
