// Regime-only counterfactual by REPLAYING the real composeLanes() (PulseWorkerV2 glm/lanes.js) with non-regime terms = 0.
import { readFileSync } from 'node:fs';
const { composeLanes } = await import(process.argv[3] + '/glm/lanes.js');
const rows = JSON.parse(readFileSync(process.argv[2]))['result'][0]['results'];
const ll = (p, y) => { p = Math.min(Math.max(p, 1e-6), 1 - 1e-6); return -(y * Math.log(p) + (1 - y) * Math.log(1 - p)); };
const b = (p, y) => (p - y) ** 2;
let n = 0, sS = 0, sR = 0, lS = 0, lR = 0, chk = 0, maxErr = 0, diffRows = 0;
for (const r of rows) {
  if (!r.lanes_json) continue;
  const L = JSON.parse(r.lanes_json); const reg = L.lanes.find((x) => x.lane === 'regime');
  if (!reg || !reg.term) continue;
  // 1) check: full replay with recorded inputs reproduces the served final
  const full = composeLanes({ baseline_p_up: r.baseline_p_up, g: L.glm.raw_term || 0, lanes: L.lanes, totalCap: L.caps.total, allowFlip: false });
  maxErr = Math.max(maxErr, Math.abs(full.final_p_up - r.final_p_up)); chk++;
  if (r.realized_up !== 0 && r.realized_up !== 1) continue;
  // 2) counterfactual: regime lane only, everything else 0, same caps and no-flip order
  const cf = composeLanes({ baseline_p_up: r.baseline_p_up, g: 0, lanes: L.lanes.map((l) => l.lane === 'regime' ? l : { ...l, term: 0 }), totalCap: L.caps.total, allowFlip: false });
  if (Math.abs(cf.final_p_up - r.final_p_up) > 1e-9) diffRows++;
  const y = r.realized_up, p0 = r.baseline_p_up; n++;
  sS += b(r.final_p_up, y) - b(p0, y); sR += b(cf.final_p_up, y) - b(p0, y);
  lS += ll(r.final_p_up, y) - ll(p0, y); lR += ll(cf.final_p_up, y) - ll(p0, y);
}
const f = (x) => (x >= 0 ? '+' : '') + x.toFixed(5);
console.log(`replay check: ${chk} rows, max |replayed final - served final| = ${maxErr.toExponential(2)}`);
console.log(`n=${n} rows where counterfactual final differs from served: ${diffRows}`);
console.log(`combined served   dBrier ${f(sS / n)}  dLogLoss ${f(lS / n)}`);
console.log(`regime-only replay dBrier ${f(sR / n)}  dLogLoss ${f(lR / n)}`);
console.log(`LM increment (score-delta difference) dBrier ${f((sS - sR) / n)}  dLogLoss ${f((lS - lR) / n)}`);
