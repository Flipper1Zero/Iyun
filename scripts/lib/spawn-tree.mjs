// starts a command line tool that runs its real work in processes of its own (wrangler starts node, which starts workerd), so that kill() stops all of them
// killing only the first one with SIGKILL left the rest running after the test, about 200 MB each
import { spawn } from 'node:child_process';

export function spawnTree(command, args, options = {}) {
  const child = spawn(command, args, { ...options, detached: true });
  const kill = (signal = 'SIGTERM') => {
    try {
      return process.kill(-child.pid, signal);
    } catch {
      return false; // already gone
    }
  };
  child.kill = kill;
  process.once('exit', () => child.pid && kill('SIGKILL'));
  return child;
}
