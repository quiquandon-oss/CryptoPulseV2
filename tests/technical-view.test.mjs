// Sentiment V2 › Technical / Decisions view models (index.html tiv* helpers) and static wiring checks.
// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = SRC.indexOf('// ---- BEGIN view-model helpers'), b = SRC.indexOf('// ---- END view-model helpers ----');
const ctx = vm.createContext({});
vm.runInContext(SRC.slice(a, b) + '\nthis.api = { tivSnapshotModel, tivGlmModel, tivImpactModel, tivLearningModel, tivDecisionModel, tivTrendText, tivMomentumText, tivAgreementText, resolveRoute, TIV_GLM_ASSET };', ctx);
const H = ctx.api;
const plain = (v) => JSON.parse(JSON.stringify(v));

const snap = (over = {}) => ({ ok: true, data: { snapshot: { asset: 'BTC', timeframe: '4h', status: 'ok', source: 'hyperliquid candleSnapshot', calc_version: 'tech-1.0.0', rules_version: 'tech-rules-1',
  snapshot_id: 'tech:BTC:4h:1:tech-1.0.0', hash: 'ab'.repeat(32), latest_candle_ts: 1, latest_close_ts: 2, calculated_ts: 3,
  quality: { n_candles: 200, coverage: 1, gaps: 0, freshness: 'fresh', unavailable_indicators: [] },
  values: { close: 67482.3, ema12: 67120.43, ema26: 66801.17, macd: 161.8, macd_signal: 92.4, macd_hist: 69.4, bb_upper: 68995.1, bb_mid: 66980.34, bb_lower: 64965.58, bb_position: 0.63, bb_bandwidth_pct: 6, atr14: 1245.6, momentum10: 832.6, roc10_pct: 1.25, rv20_pct: 2.8, rv20_annualised_pct: 131, rsi14: 58.4 },
  interpretation: { trend: { direction: 'bullish', strength: 'weak' }, momentum: { state: 'positive_weakening' }, volatility: { regime: 'moderate' }, atr: { movement_risk: 'normal', atr_pct_of_price: 1.85 }, bollinger: { position: 'middle', width_state: 'normal' }, agreement: { state: 'aligned_bullish' } }, ...over }, series: { t: [1] } } });

test('snapshot model: tiles from Worker values only, freshness explicit, unavailable never estimated', () => {
  const m = H.tivSnapshotModel(snap());
  assert.equal(m.state, 'ok'); assert.equal(m.stale, false);
  assert.deepEqual(plain(m.tiles.map((t) => [t.key, t.value])), [['close', 67482.3], ['rsi14', 58.4], ['atr14', 1245.6], ['rv20_pct', 2.8], ['momentum10', 832.6]]);
  assert.equal(H.tivSnapshotModel(snap({ status: 'stale', quality: { freshness: 'stale', unavailable_indicators: [] } })).stale, true);
  const u = H.tivSnapshotModel({ ok: true, data: { snapshot: { status: 'unavailable', reason: 'timeout', values: null } } });
  assert.equal(u.state, 'unavailable'); assert.match(u.message, /timeout.*not shown rather than estimated/);
  assert.equal(H.tivSnapshotModel({ ok: false, status: 404 }).state, 'unavailable');
  assert.equal(H.tivSnapshotModel({ ok: false, status: 503, error: 'x' }).state, 'error');
  assert.equal(H.tivSnapshotModel(null).state, 'loading');
});

test('wording: trend strength, momentum and agreement labels', () => {
  assert.equal(H.tivTrendText('bullish', 'weak'), 'Mildly bullish');
  assert.equal(H.tivTrendText('bearish', 'strong'), 'Strongly bearish');
  assert.equal(H.tivTrendText('mixed'), 'Mixed');
  assert.equal(H.tivMomentumText('positive_weakening'), 'Positive, not accelerating');
  assert.equal(H.tivAgreementText('conflicting'), 'Conflicting');
});

const glmRes = (interp, extra = {}) => ({ ok: true, data: { interpretation: interp, interpretation_technical: { primary: { labels: { trend: 'bullish', trend_strength: 'weak' } } }, latest_run: { status: 'completed' }, interpretation_run: { decision_cutoff_ts: 5 }, context_run: { run_id: 'x' }, signal: { eligibility: 'CANDIDATE' }, flags: { influence_cap: 0.03 }, ...extra } });
test('GLM card: validated assessment only; correlation and risk flags; out of scope for ETH/LINK', () => {
  const ta = { refs: ['tech:BTC:4h:2'], trend: 'bullish', momentum: 'positive_weakening', volatility: 'elevated', indicator_agreement: 'mixed', evidence_relation: 'corroborates', direction_effect: 'supports_up', risk_note: 'r', note: 'why' };
  const m = H.tivGlmModel(glmRes({ direction: 'UP', strength: 'weak', technical_assessment: ta, learning_assessment: { sample: 'insufficient' } }), 'BTC');
  assert.equal(m.state, 'ok');
  assert.deepEqual(plain(m.rows.map((r) => r.text)), ['Mildly bullish', 'Positive, not accelerating', 'Elevated', 'Mixed', 'Corroborates']);
  assert.equal(m.flags.length, 2); assert.match(m.flags[0], /correlated/); assert.match(m.flags[1], /no direction/);
  assert.equal(m.why, 'why');
  assert.equal(H.tivGlmModel(glmRes(null), 'BTC').state, 'no_interpretation');
  assert.equal(H.tivGlmModel(glmRes({ direction: 'UP' }), 'BTC').state, 'no_interpretation');   // pre glm-signal-3 answer: nothing invented
  assert.equal(H.tivGlmModel(null, 'ETH').state, 'out_of_scope');
});

test('impact: baseline + applied = final in points, cap and no-flip shown from the ledger', () => {
  const m = H.tivImpactModel({ prediction_ts: 1, baseline_p_up: 0.68, applied: 0.02, final_p_up: 0.70, cap: 0.03, mode: 'active', signal_status: 'ELIGIBLE', reason: 'applied' });
  assert.deepEqual([m.state, Math.round(m.baselinePct), Math.round(m.adjustPts), Math.round(m.finalPct), Math.round(m.capPts), m.noFlip, m.withinCap], ['ok', 68, 2, 70, 3, true, true]);
  assert.equal(H.tivImpactModel({ baseline_p_up: 0.52, applied: -0.02, final_p_up: 0.5, cap: 0.03, reason: 'applied_no_flip_capped' }).noFlip, true);
  assert.equal(H.tivImpactModel(null).state, 'none');
});

test('learning: resolved vs unresolved, small samples flagged, missing table explained', () => {
  const L = { overall: { directional: 3, correct: 2, incorrect: 1, neutral: 0, sample: 'insufficient' }, recent: [
    { signal_id: 's1', asset: 'BTC', horizon_hours: 24, trend: 'bullish', volatility: 'moderate', agreement: 'aligned_bullish', proposed_direction: 'UP', proposed_strength: 'weak', eligibility: 'CANDIDATE', evaluation: 'correct', realized_up: 1, decision_cutoff_ts: 1, resolved_ts: 2 }],
    by_trend_volatility: { 'bullish|moderate': { n: 3, correct: 2, incorrect: 1, sample: 'insufficient' } }, unresolved: { count: 4, decisions: [] }, freshness: {} };
  const m = H.tivLearningModel({ ok: true, data: { learning: L } });
  assert.equal(m.state, 'ok'); assert.equal(m.reliable, false); assert.equal(m.sampleText, 'INSUFFICIENT SAMPLE');
  assert.deepEqual([m.rows[0].evalText, m.rows[0].outcome, m.rows[0].setup], ['Correct', 'UP', 'trend bullish · moderate volatility · aligned bullish']);
  assert.equal(m.unresolved.count, 4);
  assert.equal(m.groups[0].key, 'bullish · moderate volatility');
  const missing = H.tivLearningModel({ ok: true, data: { learning: null, unavailable: 'decision outcome table not available yet' } });
  assert.equal(missing.state, 'unavailable'); assert.match(missing.message, /not been created/);
});

test('decision drill-down: eight ordered steps, missing ones named', () => {
  const r = { ok: true, data: { decision: { signal: { signal_id: 'x' }, run: { status: 'completed', input_refs_by_class: { technical_indicators: 2 }, n_items: 40, n_excluded: 2, package_hash: 'h', versions: {} },
    baseline: { baseline_p_up: 0.6, baseline_source: 'p_up' }, technical: { primary: { timeframe: '4h', status: 'ok', values: { macd: 1 } } }, learning_used: { available: true, sample: 'none' },
    interpretation: { status: 'completed', horizon: { direction: 'UP' } }, adjustments: [], outcome: null, outcome_table: 'ok' } } };
  const m = H.tivDecisionModel(r);
  assert.deepEqual(plain(m.steps.map((s) => [s.key, s.ok])), [['baseline', true], ['technical', true], ['inputs', true], ['learning', true], ['interpretation', true], ['adjustment', false], ['final', false], ['outcome', false]]);
  assert.match(m.steps[7].missing, /only after it resolves/);
  const old = H.tivDecisionModel({ ok: true, data: { decision: { signal: {}, run: { status: 'completed' }, adjustments: [] } } });
  assert.match(old.steps[1].missing, /before glm-input-4/);
});

test('routes and wiring: legacy Technical and Decisions paths resolve into Aurora; GET-only Worker routes; no indicator maths in the page', () => {
  assert.deepEqual(plain(H.resolveRoute('#sentiment-v2/technical').views), ['aur-forecast']);
  assert.deepEqual(plain(H.resolveRoute('#sentiment-v2/decisions').views), ['decision']);
  assert.ok(SRC.includes('id="view-technical"') && SRC.includes('id="view-decisions"'));
  for (const route of ['/api/technical?asset=', '/api/glm/technical', '/api/glm/learning?limit=', '/api/glm/decision?id=']) assert.ok(SRC.includes(route), route);
  assert.ok(SRC.includes("if (on('technical')) loadTechnical(force);"));
  const block = SRC.slice(SRC.indexOf('// ---- Sentiment V2 › Technical (render'), SRC.indexOf('// ---- Sentiment V2 › V2 Forecast (render'));
  assert.ok(!/method:\s*'POST'/.test(block));
  assert.ok(!/emaSeries|Math\.sqrt|ema\s*=\s*.*\*\s*k/.test(block), 'indicators are computed by the Worker, not the browser');
  assert.equal(H.TIV_GLM_ASSET, 'BTC');
  assert.match(SRC, /id="tivScope"[^>]*>.*BTC 24 h only/);
  assert.match(SRC, /GLM decisions, their bounded influence and learning exist for BTC 24 h only/);
});

test('live BTC overlay: 5-minute closes inside the window, live mid appended last, nothing invented', () => {
  const ctx2 = vm.createContext({});
  vm.runInContext(SRC.slice(a, b) + '\nthis.api = { flLiveBtcSeries, LIVE_REFRESH_MS, FL_BTC_PERIODS };', ctx2);
  const L = ctx2.api, M = 60000, t0 = Date.UTC(2026, 10, 22, 0, 0);
  const candles = [{ t: t0, c: '100' }, { t: t0 + 5 * M, c: '101' }, { t: t0 + 10 * M, c: 'x' }, { t: t0 - 60 * M, c: '99' }];
  const pts = plain(L.flLiveBtcSeries(candles, 102, t0 + 12 * M, t0, t0 + 20 * M));
  assert.deepEqual(pts, [{ x: t0 + 5 * M, y: 100 }, { x: t0 + 10 * M, y: 101 }, { x: t0 + 12 * M, y: 102, live: true }]);
  assert.deepEqual(plain(L.flLiveBtcSeries(null, null, 0, t0, t0 + M)), []);
  assert.equal(L.LIVE_REFRESH_MS, 30000);
  assert.deepEqual(plain(L.FL_BTC_PERIODS), [['12H', '12H', 43200000]]);
});

test('auto-refresh wiring: visibility-aware 30 s tick, Holdings only, never while typing, 12H default on both BTC charts', () => {
  assert.match(SRC, /setInterval\(\(\) => liveTick\(true\), LIVE_REFRESH_MS\)/);
  assert.match(SRC, /document\.visibilityState === 'hidden'\) return;/);
  assert.match(SRC, /pfView\(\) === 'holdings' && !typing\) renderPortfolio\(\)/);
  assert.match(SRC, /var _pfBtc = \{ period: '12H'/);
  assert.match(SRC, /var _fl = \{ horizon: 24, period: '12H'/);
  assert.match(SRC, /interval: '5m'/);
});

test('Holdings layout (QUI-18 PR 5a, approved mockup 2): hero with the value chart first, then coins, market signals, BTC chart collapsed', () => {
  const h = SRC.slice(SRC.indexOf('id="pf-holdings"'), SRC.indexOf('id="pf-transactions"'));
  const at = (s) => h.indexOf(s);
  assert.ok(at('id="pfHero"') > 0 && at('id="pfHero"') < at('id="pfValueChart"') && at('id="pfValueChart"') < at('aria-labelledby="pfPosTitle"'));
  assert.ok(at('aria-labelledby="pfPosTitle"') < at('id="mpSection"') && at('id="mpSection"') < at('id="pfBtcDetails"') && at('id="pfBtcDetails"') < at('aria-labelledby="pfBtcTitle"'));
  assert.match(h, /<details class="pfa-more" id="pfBtcDetails"><summary>BTC: forecast vs actual<\/summary>/);
  assert.equal(at('pfAllocTitle'), -1, 'no allocation chart: the share is in each coin row');
  assert.equal(at('pfProjKpis'), -1, 'the projection tiles are replaced by the hero cone and summary');
});
