// Regime-only counterfactual by REPLAYING the real composeLanes() (PulseWorkerV2 glm/lanes.js @ 556c374), fail-closed.
// Gate per row: required fields present AND full replay reproduces served final within 1e-9; otherwise the row is
// marked unavailable (with reason) and excluded from counterfactual scoring.
import { readFileSync } from 'node:fs';
const { composeLanes } = await import(process.argv[3] + '/glm/lanes.js');
const TOL = 1e-9;
const rows = JSON.parse(readFileSync(process.argv[2]))['result'][0]['results'];
const ll = (p, y) => { p = Math.min(Math.max(p, 1e-6), 1 - 1e-6); return -(y * Math.log(p) + (1 - y) * Math.log(1 - p)); };
const b = (p, y) => (p - y) ** 2;
const num = (x) => typeof x === 'number' && Number.isFinite(x);
const unavailable = {}; const mark = (k) => { unavailable[k] = (unavailable[k] || 0) + 1; };
let active = 0, verified = 0, maxErr = 0, n = 0, diffRows = 0, sS = 0, sR = 0, lS = 0, lR = 0;
for (const r of rows) {
  if (!r.lanes_json) continue;
  let L; try { L = JSON.parse(r.lanes_json); } catch { mark('lanes_json_unparseable'); continue; }
  const reg = Array.isArray(L.lanes) ? L.lanes.find((x) => x.lane === 'regime') : null;
  if (!reg || !reg.term) continue;                      // not regime-active
  active++;
  if (!num(r.baseline_p_up)) { mark('missing_baseline_p_up'); continue; }
  if (!num(r.final_p_up)) { mark('missing_final_p_up'); continue; }
  if (!L.caps || !num(L.caps.total)) { mark('missing_caps_total'); continue; }
  if (!L.glm || (L.glm.raw_term != null && !num(L.glm.raw_term))) { mark('missing_glm_term'); continue; }
  if (L.lanes.some((l) => !l.lane || (l.term != null && !num(l.term)) || !l.validity)) { mark('missing_lane_field'); continue; }
  const full = composeLanes({ baseline_p_up: r.baseline_p_up, g: L.glm.raw_term || 0, lanes: L.lanes, totalCap: L.caps.total, allowFlip: false });
  const err = Math.abs(full.final_p_up - r.final_p_up); maxErr = Math.max(maxErr, err);
  if (err > TOL) { mark('replay_mismatch_gt_1e-9'); continue; }
  verified++;
  if (r.realized_up !== 0 && r.realized_up !== 1) { mark('pending_outcome (not scored)'); continue; }
  const cf = composeLanes({ baseline_p_up: r.baseline_p_up, g: 0, lanes: L.lanes.map((l) => (l.lane === 'regime' ? l : { ...l, term: 0 })), totalCap: L.caps.total, allowFlip: false });
  if (Math.abs(cf.final_p_up - r.final_p_up) > TOL) diffRows++;
  const y = r.realized_up, p0 = r.baseline_p_up; n++;
  sS += b(r.final_p_up, y) - b(p0, y); sR += b(cf.final_p_up, y) - b(p0, y);
  lS += ll(r.final_p_up, y) - ll(p0, y); lR += ll(cf.final_p_up, y) - ll(p0, y);
}
const f = (x) => (x >= 0 ? '+' : '') + x.toFixed(5);
console.log(`regime-active rows: ${active}; replay-verified: ${verified}; max |replayed - served| among checked: ${maxErr.toExponential(2)}`);
console.log(`excluded/unavailable by reason: ${JSON.stringify(unavailable)}`);
if (!n) { console.log('counterfactual: unavailable (no verified resolved rows)'); process.exit(0); }
console.log(`scored (verified AND resolved) n=${n}; rows where counterfactual differs from served: ${diffRows}`);
console.log(`combined served    dBrier ${f(sS / n)}  dLogLoss ${f(lS / n)}`);
console.log(`regime-only replay dBrier ${f(sR / n)}  dLogLoss ${f(lR / n)}  [counterfactual (replay), not an observed served output]`);
console.log(`LM increment (difference of score deltas, not causal attribution) dBrier ${f((sS - sR) / n)}  dLogLoss ${f((lS - lR) / n)}`);
