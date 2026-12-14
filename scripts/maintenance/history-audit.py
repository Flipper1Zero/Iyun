#!/usr/bin/env python3
"""Scan local Git object contents without printing candidate credentials."""
import argparse
import collections
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

PATTERNS = {
    'github': re.compile(rb'\b(?:gh[pousr]_[A-Za-z0-9]{30,255}|github_pat_[A-Za-z0-9_]{40,255})\b'),
    'aws-access-key': re.compile(rb'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b'),
    'google-api-key': re.compile(rb'\bAIza[A-Za-z0-9_-]{35}\b'),
    'slack-token': re.compile(rb'\bxox[baprs]-[A-Za-z0-9-]{20,255}\b'),
    'provider-key': re.compile(rb'\bsk-(?:proj-|ant-api[0-9]+-)?[A-Za-z0-9_-]{30,255}\b'),
    'private-key': re.compile(rb'-{5}BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-{5}'),
    'literal-credential': re.compile(rb'''(?i)\b(?:api[_-]?key|access[_-]?token|client[_-]?secret|password|upload_key)\s{0,16}[:=]\s{0,16}["'][A-Za-z0-9_+/=-]{24,255}["']'''),
}
CHUNK = 64 * 1024
OVERLAP = 1024


def git(repo, *args, **kwargs):
    return subprocess.run(['git', '-C', str(repo), *args], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **kwargs).stdout


def scan(repo):
    if git(repo, 'rev-parse', '--is-shallow-repository').strip() != b'false':
        raise RuntimeError('History audit requires a non-shallow checkout')
    missing = git(repo, 'rev-list', '--all', '--objects', '--missing=print')
    if any(line.startswith(b'?') for line in missing.splitlines()):
        raise RuntimeError('History audit has missing reachable objects')
    totals = collections.Counter()
    findings = []
    proc = subprocess.Popen(['git', '-C', str(repo), 'cat-file', '--batch-all-objects', '--unordered', '--batch'], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    try:
        stream = proc.stdout
        while header := stream.readline():
            oid, kind, length = header.rstrip(b'\n').split(b' ')
            remaining = int(length)
            kind = kind.decode('ascii')
            if kind not in ('blob', 'tree', 'commit', 'tag') or remaining < 0:
                raise RuntimeError('Invalid Git object header')
            totals[kind] += 1
            matches = set()
            tail = b''
            while remaining:
                part = stream.read(min(CHUNK, remaining))
                if not part:
                    raise RuntimeError('Truncated Git object')
                remaining -= len(part)
                data = tail + part
                matches.update(name for name, pattern in PATTERNS.items() if name not in matches and pattern.search(data))
                tail = data[-OVERLAP:]
            if stream.read(1) != b'\n':
                raise RuntimeError('Invalid Git object boundary')
            if matches:
                findings.append({'object': oid.decode('ascii'), 'kind': kind, 'categories': sorted(matches)})
        if proc.wait() != 0:
            raise RuntimeError('Git object scan did not finish')
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait()
        if proc.stdout:
            proc.stdout.close()
    return totals, findings


def summary(totals, findings):
    categories = collections.Counter(category for row in findings for category in row['categories'])
    return {'objects': dict(sorted(totals.items())), 'scanned': sum(totals.values()), 'candidate_objects': len(findings), 'categories': dict(sorted(categories.items()))}


def self_test():
    with tempfile.TemporaryDirectory() as temp:
        repo = Path(temp)
        git(repo, 'init', '-q')
        git(repo, 'hash-object', '-w', '--stdin', input=b'ordinary text\x00')
        token = b'gh' + b'p_' + b'x' * 36
        data = b'\x00' * (CHUNK - 5) + token + b'\x00'
        git(repo, 'hash-object', '-w', '--stdin', input=data)
        marker = b'-' * 5 + b'BEGIN ' + b'PRIVATE KEY' + b'-' * 5
        git(repo, 'hash-object', '-w', '--stdin', input=marker)
        totals, findings = scan(repo)
        report = summary(totals, findings)
        assert report == {'objects': {'blob': 3}, 'scanned': 3, 'candidate_objects': 2, 'categories': {'github': 1, 'private-key': 1}}
        assert token.decode() not in json.dumps(report)
        assert marker.decode() not in json.dumps(report)
        print('History audit fixtures passed (binary, chunk boundary, unreachable objects, redacted summary)')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', default='.')
    parser.add_argument('--report', help='optional new private local JSON file with object IDs and categories, never upload it')
    parser.add_argument('--self-test', action='store_true')
    args = parser.parse_args()
    if args.self_test:
        self_test()
        return 0
    totals, findings = scan(Path(args.repo))
    print(json.dumps(summary(totals, findings), sort_keys=True))
    if args.report:
        fd = os.open(args.report, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'w') as out:
            json.dump(findings, out, indent=2)
    return 1 if findings else 0


if __name__ == '__main__':
    raise SystemExit(main())
