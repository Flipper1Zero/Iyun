// a free TCP port from the operating system, for the test scripts that start their own server
// a random pick from a short range occasionally landed on a port that a server from the step before had not released yet, or on a second
// server of the same test, and the test then ran against the wrong server
import net from 'node:net';

export const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
