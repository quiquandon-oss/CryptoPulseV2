import { readFileSync } from 'node:fs'; import vm from 'node:vm';
const SRC = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const a = SRC.indexOf('// ---- BEGIN view-model helpers'), b = SRC.indexOf('// ---- END view-model helpers ----');
const ctx = vm.createContext({}); vm.runInContext(SRC.slice(a, b) + '\nFL_SEAL_END = -Infinity; this.api = { flTimesfmRows, flChronosRows, qsPriceIndex, qsPopulations, qsEvaluate };', ctx);
// Usage: node parity.mjs <chart_summary.json> <PulseWorkerV2 research/qui44_scorecard/extract/ dir>
const H = ctx.api, X = (process.argv[3] || '../PulseWorkerV2/research/qui44_scorecard/extract').replace(/\/?$/, '/');
const csv = readFileSync(X + 'btc_data.csv', 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).map(c => ({ ts: Number(c[1]), btc_price: Number(c[2]) }));
const idx = H.qsPriceIndex({ ok: true, data: { prices: csv } });
const j = (f) => ({ ok: true, data: JSON.parse(readFileSync(X + f, 'utf8')) });
const rows = [...H.flTimesfmRows(j('timesfm_12h.json')), ...H.flTimesfmRows(j('timesfm_24h.json')), ...H.flChronosRows(j('chronos_ledger.json'))];
const pops = H.qsPopulations(rows);
const S = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const want = new Map(S.rows.map(r => [r.model + '|' + r.horizon + '|' + r.source_id, r]));
let n = 0, bad = [], seen = 0;
rows.forEach((r, i) => {
  const sid = r.model === 'timesfm' ? 'timesfm_' + r.id.replace('EXP-004 #', '') : 'chronos_' + r.id;
  const w = want.get(r.model + '|' + r.horizon + '|' + sid); if(!w) return; seen++;
  const e = H.qsEvaluate(r, idx, pops[i]);
  const close = (x, y) => (x === null && y === null) || (x !== null && y !== null && Math.abs(x - y) < 1e-4);
  const ok = e.population === w.population && e.join === w.join && close(e.actualPrice, w.actual_price) && close(e.apePct, w.ape_pct) && close(e.noChangeApePct, w.no_change_ape_pct) && (e.qHit === w.q10_q90_hit || (e.qHit === null && w.q10_q90_hit == null));
  n++; if(!ok) bad.push({ sid, h: r.horizon, got: [e.population, e.join, e.actualPrice, e.apePct, e.qHit], want: [w.population, w.join, w.actual_price, w.ape_pct, w.q10_q90_hit] });
});
console.log(`frontend rows ${rows.length}, summary rows ${S.rows.length}, matched ${seen}, compared ${n}, mismatches ${bad.length}`);
console.log(JSON.stringify(bad.slice(0, 5)));
