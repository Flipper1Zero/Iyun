// the Deploy workflow's first guard, run as written in deploy.yml against throwaway repositories: node tests/unit/deploy-head-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const workflow = fs.readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
const block = /- name: Refuse a commit that is no longer the head of main\n +run: \|\n((?: {10}.*\n)+)/.exec(workflow);
assert.ok(block, 'deploy.yml has the guard');
assert.ok(workflow.indexOf(block[0]) < workflow.indexOf('CLOUDFLARE_API_TOKEN: $'), 'the guard runs before anything that can reach Cloudflare');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-head-'));
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], { cwd, encoding: 'utf8' }).trim();
const origin = path.join(tmp, 'origin'), work = path.join(tmp, 'work');
git(tmp, 'init', '-q', '-b', 'main', origin);
git(origin, 'commit', '-q', '--allow-empty', '-m', 'one');
git(tmp, 'clone', '-q', origin, work);
const guard = () => spawnSync('bash', ['-e', '-c', block[1]], { cwd: work, env: { ...process.env, GITHUB_SHA: git(work, 'rev-parse', 'HEAD') } }).status;
assert.equal(guard(), 0, 'the current head of main passes');
git(origin, 'commit', '-q', '--allow-empty', '-m', 'two');
assert.equal(guard(), 1, 'an older commit is refused');
git(work, 'remote', 'set-url', 'origin', path.join(tmp, 'gone'));
assert.equal(guard(), 1, 'an unreadable remote is refused');
fs.rmSync(tmp, { recursive: true, force: true });
console.log('deploy head guard: passed');
