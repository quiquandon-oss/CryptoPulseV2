// QUI-45: CryptoPulse V2 research accuracy layer on the BTC forecast-vs-actual chart (pure helpers + static checks).
// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = SRC.indexOf('// ---- BEGIN view-model helpers'), b = SRC.indexOf('// ---- END view-model helpers ----');
const ctx = vm.createContext({});
vm.runInContext(SRC.slice(a, b) + '\nthis.api = { qsPriceIndex, qsNearestPrice, qsPopulations, qsEvaluate, qsTooltipLines, qsBarSlots, qsCompareText, qsSummaryModel, QS_SCHEMA, QS_HEADER, flTimesfmRows, flChronosRows, qsQuantilePath, qsConeBands, qsQuantile, qsBandModel, QS_QPATH_LEVELS, QS_CONE_PAIRS };', ctx);
const H = ctx.api;
const plain = (v) => JSON.parse(JSON.stringify(v));
const MIN = 60000, HR = 3600000, T0 = Date.UTC(2026, 11, 1, 12);

// Published 24 h values of the frozen QUI-44 v3 summary (qui44/chart_summary.json at research-data/qui44-chart-summary 3a98856).
const cmp = (over) => ({ n: 31, day_clusters: 30, direction: 'a_worse', share_a_worse: 0.7, median_diff_pp: 0.3, ...over });
const SUMMARY = { schema_version: 'qui44-chart-summary-1', label: 'CryptoPulse V2 research (EXP-004 TimesFM 2.5, EXP-008 Chronos-2), BTC.', generated_utc: '2026-12-14T20:14:57Z',
  source: { repository: 'quiquandon-oss/PulseWorkerV2', scorecard_outputs_commit: '586aee4e71a2407012843ab7544b58dfc0229159', scorecard_version: 'qui44-scorecard-3' },
  snapshot: { evaluation_cutoff_utc: '2026-12-13T21:01:04Z' },
  rules: { decision_rule: 'established only if the day-block bootstrap mean CI excludes 0 AND the cluster sign-flip p < 0.05', min_eligible_n: 20, interval_min_n: 60, join_tolerance_minutes: 5, stale_issue_lag_hours: 2 },
  timing: { status: 'not measurable', reason: 'not measurable: one value per forecast at the target time only' },
  relative_buckets: { warning: 'relative to a small pooled calibration sample; not a quality grade; never shown as a badge' },
  horizons: { 24: {
    models: { timesfm: { eligible_n: 68, sufficient: true, ape_median_pct: 1.535128, ape_p90_pct: 4.572109, no_change_ape_median_pct: 1.263022 },
      chronos: { eligible_n: 31, sufficient: true, ape_median_pct: 1.979334, ape_p90_pct: 6.024033, no_change_ape_median_pct: 1.682671,
        interval_q10_q90: { n: 31, hit_rate: 0.677419, nominal: 0.8, wilson95: [0.50141, 0.814306], judgement: 'too_few_to_judge' } } },
    matched: { n: 31, comparisons: {
      timesfm_vs_no_change: cmp({ mean_diff_pp: 0.86989, mean_ci95: [0.155243, 1.751964], signflip_p: 0.025499, established: true }),
      chronos_vs_no_change: cmp({ mean_diff_pp: 0.362196, mean_ci95: [-0.060115, 0.823982], signflip_p: 0.117194, established: false }),
      timesfm_vs_chronos: cmp({ mean_diff_pp: 0.507694, mean_ci95: [-0.137905, 1.280679], signflip_p: 0.187491, established: false }) } },
    matched_sensitivities: { timesfm_label_original_only: { n: 29, comparisons: {
      timesfm_vs_no_change: cmp({ n: 29, mean_diff_pp: 0.75, mean_ci95: [0.037127, 1.656768], signflip_p: 0.069, established: false }) } } } } } };

test('price index: sorted, invalid rows dropped, same-price rows within 60 s removed as the scorer does', () => {
  const idx = H.qsPriceIndex({ ok: true, data: { prices: [{ ts: T0 + 2 * MIN, btc_price: 101 }, { ts: T0, btc_price: 100 }, { ts: T0 + 30000, btc_price: 100 },
    { ts: T0 + 40000, btc_price: 100.5 }, { ts: T0 + 3 * MIN, btc_price: null }, { ts: T0 + 4 * MIN, btc_price: 0 }] } });
  assert.deepEqual(plain(idx), [[T0, 100], [T0 + 40000, 100.5], [T0 + 2 * MIN, 101]]);
  assert.deepEqual(plain(H.qsPriceIndex({ ok: false })), []);
});

test('nearest price: within ±5 min inclusive, ties take the earlier price, none beyond 5 min', () => {
  const idx = [[T0 - 2 * MIN, 99], [T0 + 2 * MIN, 101], [T0 + 20 * MIN, 105]];
  assert.deepEqual(plain(H.qsNearestPrice(idx, T0)), { ts: T0 - 2 * MIN, price: 99, offsetMin: -2 });
  assert.equal(H.qsNearestPrice(idx, T0 + 3 * MIN).price, 101);
  assert.equal(H.qsNearestPrice(idx, T0 + 15 * MIN).price, 105);
  assert.equal(H.qsNearestPrice(idx, T0 + 12 * MIN), null);
  assert.equal(H.qsNearestPrice([], T0), null);
});

const row = (over) => ({ model: 'timesfm', id: 'EXP-004 #1', horizon: 24, originTs: T0, issuedTs: T0 + 10 * MIN, targetTs: T0 + 24 * HR, p0: 100, forecastPrice: 102, q10: null, q90: null, ...over });

test('populations: duplicate origin > retrospective > stale > live; the first issued copy is kept', () => {
  const rows = [row({ id: 'EXP-004 #2', issuedTs: T0 + 30 * MIN }), row({ id: 'EXP-004 #1' }), row({ id: 'r', originTs: T0 + HR, issuedTs: T0 + 25 * HR, targetTs: T0 + 25 * HR }),
    row({ id: 's', originTs: T0 + 2 * HR, issuedTs: T0 + 4 * HR + 1 }), row({ id: 'e', originTs: T0 + 3 * HR, issuedTs: T0 + 5 * HR }), row({ id: 'm', originTs: T0 + 4 * HR, issuedTs: null }),
    row({ id: 'c', model: 'chronos', issuedTs: T0 + 40 * MIN }), row({ id: 'h12', horizon: 12, issuedTs: T0 + 50 * MIN })];
  assert.deepEqual(plain(H.qsPopulations(rows)), ['duplicate_origin', 'live', 'retrospective', 'stale', 'live', 'issue_time_missing', 'live', 'live']);
});

test('evaluate: not due, no price within 5 min, scored with APE, no-change APE and q10–q90 hit', () => {
  const idx = [[T0, 100], [T0 + 24 * HR + MIN, 101], [T0 + 30 * HR, 103], [T0 + 60 * HR, 104]];
  const e = H.qsEvaluate(row({ model: 'chronos', q10: 99, q90: 103 }), idx, 'live');
  assert.deepEqual([e.join, e.actualPrice, e.eligible, e.qHit, e.offsetMin], ['ok', 101, true, true, 1]);
  assert.ok(Math.abs(e.apePct - 100 / 101) < 1e-9 && Math.abs(e.noChangeApePct - 100 / 101) < 1e-9);
  assert.equal(H.qsEvaluate(row({ targetTs: T0 + 40 * HR }), idx, 'stale').join, 'no_price_within_tolerance');
  assert.equal(H.qsEvaluate(row({ targetTs: T0 + 40 * HR }), idx, 'stale').eligible, false);
  // target inside the last 5 min of the series: not due yet, exactly like the scorer's cutoff rule
  assert.equal(H.qsEvaluate(row({ targetTs: T0 + 60 * HR - 2 * MIN }), idx, 'live').join, 'not_due');
  assert.equal(H.qsEvaluate(row({ targetTs: T0 + 70 * HR }), idx, 'live').join, 'not_due');
});

test('tooltip lines state eligibility and the measured errors only', () => {
  const l = H.qsTooltipLines({ population: 'stale', join: 'ok', apePct: 1.234, noChangeApePct: 0.5, qHit: false });
  assert.deepEqual(plain(l), ['Excluded: stale (issued more than 2 h after its origin)', 'APE 1.23% · no-change APE 0.50%', 'Actual outside the q10–q90 range']);
  assert.match(H.qsTooltipLines({ population: 'live', join: 'no_price_within_tolerance', qHit: null }).join(' '), /No BTC price within ±5 min/);
});

test('Chronos-2 bars: one slot per forecast; bars sharing a target get distinct slots', () => {
  assert.deepEqual(plain(H.qsBarSlots([{ targetTs: 1 }, { targetTs: 2 }, { targetTs: 1 }])), [{ slot: 0, of: 2 }, { slot: 0, of: 1 }, { slot: 1, of: 2 }]);
});

test('summary 24 h: values as published; TimesFM vs no-change established; the other comparisons and the original-only sensitivity are not', () => {
  const m = H.qsSummaryModel({ ok: true, data: SUMMARY }, 24);
  assert.equal(m.state, 'ok');
  assert.equal(m.header, 'CryptoPulse V2 research · not financial advice');
  assert.deepEqual(plain(m.models.map((x) => [x.key, x.n, x.medianApe, x.p90Ape, x.noChangeMedianApe])), [['timesfm', 68, 1.535128, 4.572109, 1.263022], ['chronos', 31, 1.979334, 6.024033, 1.682671]]);
  const c = Object.fromEntries(m.comparisons.map((x) => [x.key, x]));
  assert.equal(c.timesfm_vs_no_change.established, true);
  assert.match(c.timesfm_vs_no_change.text, /^TimesFM 2\.5 error was larger than no-change: established \(mean APE difference \+0\.87 pp, 95% CI \+0\.16 to \+1\.75, p = 0\.025, n = 31 matched\)/);
  assert.equal(c.chronos_vs_no_change.established, false); assert.match(c.chronos_vs_no_change.text, /^Chronos-2 vs no-change: not established/);
  assert.equal(c.timesfm_vs_chronos.established, false); assert.match(c.timesfm_vs_chronos.text, /^TimesFM 2\.5 vs Chronos-2: not established/);
  const s = m.sensitivities.find((x) => x.name === 'timesfm_label_original_only');
  assert.equal(s.rows[0].established, false); assert.match(s.rows[0].text, /not established .*p = 0\.069/);
  assert.equal(m.chips[0], 'Timing: not measurable');
  assert.match(m.chips[1], /21 of 31 .*too few to judge \(needs n ≥ 60\)/);
});

test('summary: wrong schema, missing horizon or failed load -> unavailable, never invented', () => {
  assert.equal(H.qsSummaryModel({ ok: true, data: { ...SUMMARY, schema_version: 'qui44-chart-summary-2' } }, 24).state, 'unavailable');
  assert.equal(H.qsSummaryModel({ ok: true, data: SUMMARY }, 12).state, 'unavailable');
  assert.equal(H.qsSummaryModel({ ok: false }, 24).state, 'unavailable');
  assert.equal(H.qsSummaryModel(null, 24).state, 'unavailable');
});

test('no winner, badge or composite wording in any comparison text', () => {
  const m = H.qsSummaryModel({ ok: true, data: SUMMARY }, 24);
  const all = m.comparisons.concat(m.sensitivities.flatMap((x) => x.rows)).map((x) => x.text).join(' ') + m.chips.join(' ');
  assert.doesNotMatch(all, /\b(winner|wins|best|better|beats|outperform|score|grade|rating)\b/i);
});

test('page wiring: summary URL on the research-data branch; diamonds and tooltips use the ±5 min evaluation, not the stored actual', () => {
  assert.match(SRC, /var QS_SUMMARY_URL = 'https:\/\/raw\.githubusercontent\.com\/quiquandon-oss\/CryptoPulseV2\/refs\/heads\/research-data\/qui44-chart-summary\/qui44\/chart_summary\.json';/);
  const fn = SRC.slice(SRC.indexOf('function renderFlMain('), SRC.indexOf('function renderFlPerformance('));
  assert.match(fn, /qsEvaluate\(/); assert.match(fn, /y: e\.actualPrice/);
  assert.doesNotMatch(fn, /r\.actualPrice/);
  assert.doesNotMatch(fn, /r\.correct/);
  for(const id of ['pfBtcSummary', 'flMainSummary', 'sv3BtcSummary']) assert.match(SRC, new RegExp(`id="${id}"`));
  const strip = SRC.slice(SRC.indexOf('function qsStripHtml('), SRC.indexOf('function renderFlMain('));
  assert.doesNotMatch(strip, /chip\(/, 'the strip uses no status badge helper');
  assert.match(strip, /Show excluded/); assert.match(strip, /More: method and source/);
});


// ---------------------------------------------------------------- quantile path + cone (PulseWorkerV2 #258)
const LV = [0.01, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.99];
// Synthetic, monotone path: step k (1-based) widens with k. Shape only; not real data.
const mkPath = (steps, p0) => Array.from({ length: steps }, (_, k) => LV.map((q) => Math.round((p0 * (1 + (q - 0.5) * 0.02 * (k + 1))) * 100) / 100));
const ledgerRow = (over = {}) => { const path = mkPath(8, 47000), last = path[7];
  return { id: 'BTC_24h_x', coin: 'BTC', horizon_hours: 24, input_end_ts: T0, issued_ts: T0 + 2 * MIN, target_ts: T0 + 24 * HR, price_at_prediction: 47000,
    forecast_median: last[10], forecast_q10: last[2], forecast_q90: last[18], predicted_return_pct: 0, status: 'pending', forecast_file: 'f.json',
    forecast_horizon_steps: 8, step_ms: 3 * HR, quantile_path_levels: LV, quantile_path: path, ...over }; };

test('quantile path: accepted only when levels, step count, order and the headline values all agree', () => {
  assert.equal(H.QS_QPATH_LEVELS.length, 21);
  const ok = H.qsQuantilePath(ledgerRow());
  assert.equal(ok.stepMs, 3 * HR); assert.equal(ok.steps.length, 8);
  assert.equal(H.qsQuantilePath(ledgerRow({ quantile_path: undefined })), null, 'older files: no path');
  assert.equal(H.qsQuantilePath(ledgerRow({ quantile_path_levels: LV.slice(1) })), null, 'levels');
  assert.equal(H.qsQuantilePath(ledgerRow({ forecast_horizon_steps: 4 })), null, 'step count');
  assert.equal(H.qsQuantilePath(ledgerRow({ step_ms: 0 })), null, 'step size');
  const bad = mkPath(8, 47000); bad[3][5] = bad[3][4] - 1;
  assert.equal(H.qsQuantilePath(ledgerRow({ quantile_path: bad })), null, 'out-of-order levels');
  assert.equal(H.qsQuantilePath(ledgerRow({ forecast_q90: 1 })), null, 'last step must equal the headline q90');
  const nan = mkPath(8, 47000); nan[0][0] = NaN;
  assert.equal(H.qsQuantilePath(ledgerRow({ quantile_path: nan })), null, 'non-finite');
  const rows = H.flChronosRows({ ok: true, data: { forecasts: [ledgerRow(), ledgerRow({ id: 'old', input_end_ts: T0 + HR, quantile_path: undefined })] } });
  assert.ok(rows[0].qpath && rows[1].qpath === null);
});

test('cone: stored values only, from the origin (zero width) through every step', () => {
  const [r] = H.flChronosRows({ ok: true, data: { forecasts: [ledgerRow()] } });
  const bands = plain(H.qsConeBands(r));
  assert.deepEqual(bands.map((b) => [b.lo, b.hi]), [[0.05, 0.95], [0.1, 0.9], [0.25, 0.75]]);
  for(const b of bands){
    assert.equal(b.pts.length, 9);
    assert.deepEqual(b.pts[0], { x: T0, lo: 47000, hi: 47000 });
    b.pts.slice(1).forEach((p, k) => { assert.equal(p.x, T0 + (k + 1) * 3 * HR);
      assert.equal(p.lo, r.qpath.steps[k][LV.indexOf(b.lo)]); assert.equal(p.hi, r.qpath.steps[k][LV.indexOf(b.hi)]); });
  }
  assert.equal(bands[1].pts[8].lo, r.q10); assert.equal(bands[1].pts[8].hi, r.q90);
  assert.deepEqual(plain(H.qsConeBands({ ...r, qpath: null })), []);
});

// ---------------------------------------------------------------- benchmark-relative quartile bands
// The real published summary (research-data/qui44-chart-summary 3a98856, sha256 75eb947e…), copied as a fixture.
const REAL = JSON.parse(readFileSync(new URL('./fixtures/qui44-chart-summary-3a98856.json', import.meta.url), 'utf8'));

test('quartile bands: matched cohort on the published rows reproduces the scorecard matched n and the cut-offs', () => {
  const b = H.qsBandModel(REAL, 24);
  assert.equal(b.state, 'ok');
  assert.equal(b.n, REAL.horizons['24'].matched.n);                        // 31, as the scorecard's matched comparisons
  assert.deepEqual(plain(b.cuts).map((c) => +c.toFixed(3)), [0.766, 1.683, 3.37]);
  const by = Object.fromEntries(b.rows.map((r) => [r.key, r]));
  assert.deepEqual(plain(by.timesfm.counts), [5, 5, 10, 11]); assert.deepEqual(plain(by.chronos.counts), [6, 6, 10, 9]);
  assert.deepEqual(plain(by.no_change.counts), [8, 8, 7, 8]);                      // ~25% each by construction
  for(const r of b.rows) assert.equal(r.counts.reduce((x, y) => x + y, 0), 31);
  assert.equal(by.timesfm.medianBand, 3); assert.equal(by.chronos.medianBand, 3); assert.equal(by.no_change.medianBand, null);
  assert.equal(H.qsBandModel(REAL, 12).n, REAL.horizons['12'].matched.n);    // 32 at 12 h
});

test('quartile bands: too few matched origins -> insufficient; no rows -> unavailable (nothing invented)', () => {
  const few = { ...REAL, rows: REAL.rows.filter((r) => r.horizon === 24).slice(0, 20) };
  assert.equal(H.qsBandModel(few, 24).state, 'insufficient');
  assert.equal(H.qsBandModel({ ...REAL, rows: undefined }, 24).state, 'unavailable');
  assert.equal(H.qsSummaryModel({ ok: true, data: REAL }, 24).bands.state, 'ok');
});

test('page source: cone and bands carry no probability percentages, grades or overall rating', () => {
  const a2 = SRC.indexOf('function qsStripHtml'), b2 = SRC.indexOf('function renderFlPerformance');
  const ui = SRC.slice(a2, b2);
  assert.doesNotMatch(ui, /Excellent|Overall rating/);                        // headings only; the disclosure says it is not one
  assert.doesNotMatch(ui, /probability of (?!touching)/i);
  assert.match(ui, /In-sample, this sample only/); assert.match(ui, /visual connections only, and intermediate-time quantiles are not model outputs/);
  assert.match(ui, /not probabilities/); assert.match(ui, /`\$\{c\}\/\$\{bm\.n\}`/); assert.doesNotMatch(ui, /Math\.round\(c \/ bm\.n \* 100\)/); assert.match(ui, /Median-error band/); assert.match(ui, /No percentages are shown/);
  assert.match(ui, /not the probability of touching/); assert.match(ui, /still a \$\{m\.horizon\} h forecast/);
  assert.doesNotMatch(ui, /chance of \d|\d+% chance|% probability/i);
});
