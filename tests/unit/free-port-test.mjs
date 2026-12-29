import assert from 'node:assert/strict';
import net from 'node:net';
import { freePort, freePorts } from '../../scripts/lib/free-port.mjs';

const ports = await freePorts(8);
assert.equal(ports.length, 8);
assert.equal(new Set(ports).size, 8, 'every reserved port must be distinct');

const servers = ports.map((port) => new net.Server());
await Promise.all(servers.map((server, i) => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(ports[i], '127.0.0.1', resolve);
})));
await Promise.all(servers.map((server) => new Promise((resolve, reject) => {
  server.close((error) => error ? reject(error) : resolve());
})));

const single = await freePort();
assert(Number.isInteger(single) && single > 0);
console.log('free-port: 8 distinct ports reserved and rebound successfully');
