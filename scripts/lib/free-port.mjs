// Allocate several distinct ephemeral ports while keeping earlier reservations open.
// This prevents consecutive freePort calls from returning the same port before a server
// has a chance to bind it.
import net from 'node:net';

export const freePorts = async (count = 1) => {
  if (!Number.isInteger(count) || count < 1 || count > 32) throw new RangeError('count must be 1..32');
  const servers = [];
  try {
    for (let i = 0; i < count; i++) {
      const server = net.createServer();
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
          server.removeListener('error', reject);
          servers.push(server);
          resolve();
        });
      });
    }
    return await Promise.all(servers.map((server) => new Promise((resolve, reject) => {
      const port = server.address().port;
      server.close((error) => error ? reject(error) : resolve(port));
    })));
  } catch (error) {
    await Promise.all(servers.map((server) => new Promise((resolve) => server.close(() => resolve()))));
    throw error;
  }
};

export const freePort = async () => (await freePorts(1))[0];
