// Reproducible negative test for replay.mjs: builds altered copies of the extract in a temp dir and asserts that every
// defect is counted as unavailable (never skipped silently) and that clean rows are unaffected.
// Usage: node replay_negative_test.mjs <extract.json> <PulseWorkerV2 checkout>
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const [, , SRC, PW] = process.argv;
const base = JSON.parse(readFileSync(SRC));
const dir = mkdtempSync(join(tmpdir(), 'qui16-neg-'));
const run = (d) => { const p = join(dir, 'x.json'); writeFileSync(p, JSON.stringify(d));
  return JSON.parse(execFileSync('node', [new URL('./replay.mjs', import.meta.url).pathname, p, PW, '--json']).toString()); };
const clean = run(base);
const rowsOf = (d) => d.result[0].results;
const activeIdx = rowsOf(base).map((r, i) => [r, i]).filter(([r]) => r.lanes_json && (JSON.parse(r.lanes_json).lanes.find((l) => l.lane === 'regime') || {}).term).map(([, i]) => i);
const mutate = (fn) => { const d = structuredClone(base); fn(rowsOf(d)); return run(d); };
const cases = [
  ['unavailable:replay_mismatch_gt_1e-9', (rs) => { rs[activeIdx[0]].final_p_up += 0.01; }],
  ['unavailable:missing_baseline_p_up', (rs) => { rs[activeIdx[1]].baseline_p_up = null; }],
  ['unavailable:missing_lane_row', (rs) => { rs[activeIdx[2]].lanes_json = null; }],
  ['unavailable:lanes_json_unparseable', (rs) => { rs[activeIdx[3]].lanes_json = '{bad'; }],
  ['unavailable:missing_regime_record', (rs) => { const L = JSON.parse(rs[activeIdx[4]].lanes_json); L.lanes = L.lanes.filter((l) => l.lane !== 'regime'); rs[activeIdx[4]].lanes_json = JSON.stringify(L); }],
  ['unavailable:missing_regime_term', (rs) => { const L = JSON.parse(rs[activeIdx[5]].lanes_json); L.lanes.find((l) => l.lane === 'regime').term = null; rs[activeIdx[5]].lanes_json = JSON.stringify(L); }],
];
console.log(`clean: rows ${clean.extract_rows}, all classified ${clean.all_rows_classified}, active ${clean.regime_active}, verified ${clean.replay_verified}, scored ${clean.scored_n}`);
assert.equal(clean.all_rows_classified, true); assert.equal(clean.max_abs_replay_error, 0);
for (const [reason, fn] of cases) {
  const r = mutate(fn);
  assert.equal(r.all_rows_classified, true, reason + ': not all rows classified');
  assert.equal(r.classes[reason], 1, reason + ': not counted as unavailable');
  assert.equal(r.regime_active + (reason.includes('lane_row') || reason.includes('unparseable') || reason.includes('regime_record') || reason.includes('regime_term') ? 1 : 0), clean.regime_active, reason + ': active count drift');
  console.log(`PASS ${reason}: counted 1; all ${r.extract_rows} rows classified; verified ${r.replay_verified}`);
}
console.log('ALL NEGATIVE TESTS PASSED');
