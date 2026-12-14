// QUI-16 regime-only counterfactual by REPLAYING the real composeLanes() (PulseWorkerV2 glm/lanes.js @ 556c374). Fail-closed.
// 1) Population: EVERY extract row is classified; nothing is skipped silently.
//    - Expected ticks: one per 3h UTC slot (00,03,..,21), per worker.js:11982-11988 @ 556c374. Slots in the lane period
//      with no glm_adjustments row are listed as missing_tick (cause unknowable from this extract).
//    - Lane period = from the first row carrying lanes_json. The lane-enable flag is not stored per row, so this boundary
//      is inferred from the data and stated as such.
//    - In the lane period: no lanes_json, unparseable lanes_json, no regime record, or a non-numeric regime term
//      => unavailable (with reason). Regime term 0 => regime_inactive (with state/reason).
// 2) Gate for regime-active rows: required fields present AND full replay == served final within 1e-9, else unavailable.
// 3) Only verified AND resolved rows are scored; pending rows are counted, not scored.
// Usage: node replay.mjs <extract.json> <PulseWorkerV2 checkout> [--json]
import { readFileSync } from 'node:fs';
const { composeLanes } = await import(process.argv[3] + '/glm/lanes.js');
const TOL = 1e-9, H3 = 3 * 3600e3;
const rows = JSON.parse(readFileSync(process.argv[2]))['result'][0]['results'].slice().sort((a, b) => a.prediction_ts - b.prediction_ts);
const ll = (p, y) => { p = Math.min(Math.max(p, 1e-6), 1 - 1e-6); return -(y * Math.log(p) + (1 - y) * Math.log(1 - p)); };
const b = (p, y) => (p - y) ** 2;
const num = (x) => typeof x === 'number' && Number.isFinite(x);
const iso = (t) => new Date(t).toISOString().slice(0, 16) + 'Z';
const cls = {}; const add = (k) => { cls[k] = (cls[k] || 0) + 1; };
const firstLane = rows.find((r) => r.lanes_json);
const laneStart = firstLane ? firstLane.prediction_ts : null;
// slot reconciliation (lane period)
const missingSlots = [];
if (laneStart != null) {
  const slot = (t) => Math.floor(t / H3) * H3;
  const have = new Set(rows.filter((r) => r.prediction_ts >= laneStart).map((r) => slot(r.prediction_ts)));
  const last = slot(rows[rows.length - 1].prediction_ts);
  for (let s = slot(laneStart); s <= last; s += H3) if (!have.has(s)) missingSlots.push(iso(s));
}
let active = 0, verified = 0, maxErr = 0, n = 0, diffRows = 0, sS = 0, sR = 0, lS = 0, lR = 0;
for (const r of rows) {
  if (laneStart == null || r.prediction_ts < laneStart) { add('out_of_scope:pre_lane_period'); continue; }
  if (!r.lanes_json) { add('unavailable:missing_lane_row'); continue; }
  let L; try { L = JSON.parse(r.lanes_json); } catch { add('unavailable:lanes_json_unparseable'); continue; }
  const reg = Array.isArray(L.lanes) ? L.lanes.find((x) => x.lane === 'regime') : null;
  if (!reg) { add('unavailable:missing_regime_record'); continue; }
  if (!num(reg.term)) { add('unavailable:missing_regime_term'); continue; }
  if (reg.term === 0) { add(`regime_inactive:${reg.state ?? 'state_unknown'}${reg.abstain_reason ? ':' + reg.abstain_reason : ''}`); continue; }
  active++;
  if (!num(r.baseline_p_up)) { add('unavailable:missing_baseline_p_up'); continue; }
  if (!num(r.final_p_up)) { add('unavailable:missing_final_p_up'); continue; }
  if (!L.caps || !num(L.caps.total)) { add('unavailable:missing_caps_total'); continue; }
  if (!L.glm || (L.glm.raw_term != null && !num(L.glm.raw_term))) { add('unavailable:missing_glm_term'); continue; }
  if (L.lanes.some((l) => !l.lane || (l.term != null && !num(l.term)) || !l.validity)) { add('unavailable:missing_lane_field'); continue; }
  const full = composeLanes({ baseline_p_up: r.baseline_p_up, g: L.glm.raw_term || 0, lanes: L.lanes, totalCap: L.caps.total, allowFlip: false });
  const err = Math.abs(full.final_p_up - r.final_p_up); maxErr = Math.max(maxErr, err);
  if (err > TOL) { add('unavailable:replay_mismatch_gt_1e-9'); continue; }
  verified++;
  if (r.realized_up !== 0 && r.realized_up !== 1) { add('verified:pending_outcome_not_scored'); continue; }
  add('verified:scored');
  const cf = composeLanes({ baseline_p_up: r.baseline_p_up, g: 0, lanes: L.lanes.map((l) => (l.lane === 'regime' ? l : { ...l, term: 0 })), totalCap: L.caps.total, allowFlip: false });
  if (Math.abs(cf.final_p_up - r.final_p_up) > TOL) diffRows++;
  const y = r.realized_up, p0 = r.baseline_p_up; n++;
  sS += b(r.final_p_up, y) - b(p0, y); sR += b(cf.final_p_up, y) - b(p0, y);
  lS += ll(r.final_p_up, y) - ll(p0, y); lR += ll(cf.final_p_up, y) - ll(p0, y);
}
const total = Object.values(cls).reduce((a, c) => a + c, 0);
const res = { extract_rows: rows.length, classified_rows: total, all_rows_classified: total === rows.length,
  lane_period_start: laneStart == null ? null : iso(laneStart), lane_period_start_basis: 'inferred: first row with lanes_json',
  missing_3h_slots_in_lane_period: missingSlots, classes: cls, regime_active: active, replay_verified: verified,
  max_abs_replay_error: maxErr, scored_n: n, cf_differs_rows: diffRows };
if (n) Object.assign(res, { combined_served: { dBrier: sS / n, dLogLoss: lS / n },
  regime_only_replay: { dBrier: sR / n, dLogLoss: lR / n, label: 'counterfactual (replay), not an observed served output' },
  lm_increment: { dBrier: (sS - sR) / n, dLogLoss: (lS - lR) / n, label: 'difference of score deltas, not causal attribution' } });
else res.counterfactual = 'unavailable (no verified resolved rows)';
if (process.argv.includes('--json')) { console.log(JSON.stringify(res)); process.exit(0); }
const f = (x) => (x >= 0 ? '+' : '') + x.toFixed(5);
console.log(`population: extract rows ${res.extract_rows}; classified ${res.classified_rows}; all classified: ${res.all_rows_classified}`);
console.log(`lane period from ${res.lane_period_start} (${res.lane_period_start_basis}); missing 3h slots in lane period: ${missingSlots.length ? missingSlots.join(', ') : 'none'}`);
console.log(`classes: ${JSON.stringify(cls)}`);
console.log(`regime-active ${active}; replay-verified ${verified}; max |replayed - served| ${maxErr.toExponential(2)}; scored n=${n}; counterfactual differs on ${diffRows}`);
if (n) {
  console.log(`combined served    dBrier ${f(res.combined_served.dBrier)}  dLogLoss ${f(res.combined_served.dLogLoss)}`);
  console.log(`regime-only replay dBrier ${f(res.regime_only_replay.dBrier)}  dLogLoss ${f(res.regime_only_replay.dLogLoss)}  [${res.regime_only_replay.label}]`);
  console.log(`LM increment       dBrier ${f(res.lm_increment.dBrier)}  dLogLoss ${f(res.lm_increment.dLogLoss)}  [${res.lm_increment.label}]`);
} else console.log(res.counterfactual);
