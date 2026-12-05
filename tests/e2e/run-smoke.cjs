#!/usr/bin/env node
// QUI-18 PR 1: one gate for the browser smoke scripts.
// Usage: node tests/e2e/run-smoke.cjs <url> <script-name> [<script-name> ...]
// Each script runs as `node tests/e2e/<name>.cjs <url>`. A script fails the gate if ANY of these is true:
//   - its process exits non-zero;
//   - a line of its output starts with "FAIL";
//   - its summary says "<n> failed" with n > 0;
//   - it prints no line that starts with "PASS" (it reported nothing, so nothing was proved).
// All scripts run, even after a failure, so one CI run shows every problem. The gate exits 1 if any script failed.
'use strict';
const path = require('path');
const { spawnSync } = require('child_process');

function classify(output, status) {
  const text = String(output || '');
  const lines = text.split(/\r?\n/);
  const failLines = lines.filter((l) => /^\s*FAIL\b/.test(l));
  const passCount = lines.filter((l) => /^\s*PASS\b/.test(l)).length;
  const summaryFailed = [...text.matchAll(/(\d+)\s+failed\b/g)].reduce((n, m) => Math.max(n, Number(m[1])), 0);
  const reasons = [];
  if (status !== 0) reasons.push(`exit status ${status === null ? 'null (killed)' : status}`);
  if (failLines.length) reasons.push(`${failLines.length} FAIL line(s)`);
  if (summaryFailed > 0) reasons.push(`summary reports ${summaryFailed} failed`);
  if (passCount === 0) reasons.push('no PASS line');
  return { ok: reasons.length === 0, passCount, failLines, reasons };
}

function runOne(dir, name, url) {
  const file = path.join(dir, name.endsWith('.cjs') ? name : name + '.cjs');
  const r = spawnSync(process.execPath, [file, url], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60 * 1000 });
  const output = (r.stdout || '') + (r.stderr || '') + (r.error ? '\n' + String(r.error) : '');
  return { name, output, ...classify(output, r.error ? 1 : r.status) };
}

function main(argv) {
  const [url, ...names] = argv;
  if (!url || !names.length) { console.error('usage: run-smoke.cjs <url> <script-name>...'); return 2; }
  const dir = process.env.SMOKE_DIR || __dirname;
  const results = [];
  for (const name of names) {
    console.log(`== ${name}`);
    const res = runOne(dir, name, url);
    process.stdout.write(res.output.endsWith('\n') ? res.output : res.output + '\n');
    if (!res.ok) for (const l of res.failLines) console.log(`::error title=${name}::${l.trim()}`);
    results.push(res);
  }
  console.log('\n== Smoke gate summary');
  for (const r of results) console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${r.name}: ${r.passCount} PASS${r.ok ? '' : ' — ' + r.reasons.join('; ')}`);
  const bad = results.filter((r) => !r.ok).length;
  console.log(bad ? `\nSmoke gate FAILED: ${bad} of ${results.length} script(s).` : `\nSmoke gate passed: ${results.length} script(s).`);
  return bad ? 1 : 0;
}

module.exports = { classify };
if (require.main === module) process.exit(main(process.argv.slice(2)));
