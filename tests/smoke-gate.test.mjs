// QUI-18 PR 1: the browser smoke gate must fail on any FAIL output, not only on a non-zero exit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.dirname(fileURLToPath(import.meta.url));
const { classify } = require('./e2e/run-smoke.cjs');
const runner = path.join(root, 'e2e', 'run-smoke.cjs');
const fixtures = path.join(root, 'fixtures', 'smoke-gate');
const run = (...names) => spawnSync(process.execPath, [runner, 'http://127.0.0.1:1/unused', ...names],
  { encoding: 'utf8', env: { ...process.env, SMOKE_DIR: fixtures } });

test('classify: clean output with exit 0 passes', () => {
  const r = classify('PASS a\nPASS b\n\n2 passed, 0 failed', 0);
  assert.equal(r.ok, true); assert.equal(r.passCount, 2);
});
test('classify: a FAIL line fails even with exit 0', () => {
  const r = classify('PASS a\nFAIL b\n\n1 passed, 1 failed', 0);
  assert.equal(r.ok, false); assert.match(r.reasons.join(), /1 FAIL line/);
});
test('classify: a "<n> failed" summary fails even without a FAIL line', () => {
  assert.equal(classify('PASS a\n\n1 passed, 3 failed', 0).ok, false);
});
test('classify: a non-zero exit fails even with only PASS lines', () => {
  assert.equal(classify('PASS a', 1).ok, false);
  assert.equal(classify('PASS a', null).ok, false);
});
test('classify: no PASS line fails (nothing was proved)', () => {
  assert.equal(classify('started', 0).ok, false);
});
test('classify: "0 failed" and words containing FAIL do not fail', () => {
  assert.equal(classify('PASS shows FAILED badge\n\n1 passed, 0 failed', 0).ok, true);
});
test('runner exits 0 when every script passes', () => {
  const r = run('pass');
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /Smoke gate passed: 1 script/);
});
test('runner exits 1 on a FAIL line with exit 0, and still runs the other scripts', () => {
  const r = run('fail-line-exit0', 'pass');
  assert.equal(r.status, 1); assert.match(r.stdout, /== pass/);
  assert.match(r.stdout, /FAIL fail-line-exit0: 1 PASS — 1 FAIL line\(s\); summary reports 1 failed/);
  assert.match(r.stdout, /OK {3}pass: 2 PASS/);
});
test('runner exits 1 on a non-zero exit and on a script with no PASS line', () => {
  assert.equal(run('exit1').status, 1);
  assert.equal(run('no-pass').status, 1);
});
test('CI runs the browser smoke scripts through the gate', async () => {
  const fs = await import('node:fs');
  const wf = fs.readFileSync(path.join(root, '..', '.github', 'workflows', 'test.yml'), 'utf8');
  assert.match(wf, /node tests\/e2e\/run-smoke\.cjs /);
  assert.doesNotMatch(wf, /node tests\/e2e\/\$t\.cjs/);
});
