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

// Wait for the Wrangler parent to exit after terminating the whole process group.
// This keeps sequential local-Worker scenarios from racing the previous workerd shutdown.
export async function stopTree(child, signal = 'SIGTERM', timeoutMs = 5000) {
  if (!child?.pid) return;
  let resolveClosed;
  const closed = new Promise((resolve) => { resolveClosed = resolve; });
  const onClose = () => resolveClosed();
  if (child.exitCode !== null || child.signalCode !== null) resolveClosed();
  else child.once('close', onClose);
  child.kill(signal);
  await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, timeoutMs))]);
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL');
    await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, timeoutMs))]);
  }
  child.removeListener('close', onClose);
}
