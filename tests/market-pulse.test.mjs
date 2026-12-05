// Market Pulse (Portfolio › Holdings, 2026-11-22): pure helpers. Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = SRC.indexOf('// ---- BEGIN view-model helpers'), b = SRC.indexOf('// ---- END view-model helpers ----');
const ctx = vm.createContext({});
vm.runInContext(SRC.slice(a, b) + '\nthis.api = { mpClassify, mpChange, mpProjection, mpAverage, mpCoverage, mpTrend30, mpBottomModel, mpLatestScore, mpMoney, mpSigned, mpPct, mpGaugeSvg, MP_STALE_MS };', ctx);
const M = ctx.api;
const plain = (v) => JSON.parse(JSON.stringify(v));
const H = 3600000, NOW = Date.UTC(2026, 10, 22, 10, 0);

test('classification: < 45 bearish, 45–55 neutral, > 55 bullish; no score is null (never neutral by default)', () => {
  assert.equal(M.mpClassify(32).label, 'BEARISH'); assert.equal(M.mpClassify(32).tone, 'bad');
  assert.equal(M.mpClassify(44.9).key, 'bearish'); assert.equal(M.mpClassify(45).key, 'neutral'); assert.equal(M.mpClassify(55).key, 'neutral');
  assert.equal(M.mpClassify(55.1).key, 'bullish'); assert.equal(M.mpClassify(68).label, 'BULLISH'); assert.equal(M.mpClassify(68).tone, 'good');
  assert.equal(M.mpClassify(50).tone, 'warn');
  for(const v of [null, undefined, NaN]) assert.equal(M.mpClassify(v), null);
});

test('latest score per model, independently, with staleness; none -> unavailable', () => {
  const pts = [{ ts: NOW - 30 * H, v1: 29, v2: null }, { ts: NOW - 2 * H, v1: 32, v2: null }, { ts: NOW - H, v1: null, v2: 68 }];
  const v1 = M.mpLatestScore(pts, 'v1', NOW), v2 = M.mpLatestScore(pts, 'v2', NOW);
  assert.equal(v1.score, 32); assert.equal(v1.cls.key, 'bearish'); assert.equal(v1.stale, false);
  assert.equal(v2.score, 68); assert.equal(v2.cls.key, 'bullish');
  assert.equal(M.mpLatestScore([{ ts: NOW - 40 * H, v1: 30 }], 'v1', NOW).stale, true);
  assert.equal(M.mpLatestScore([{ ts: NOW, v1: null }], 'v1', NOW).available, false);
});

test('change: absolute and percentage against the current value; invalid inputs give no change', () => {
  assert.deepEqual(plain(M.mpChange(2580, 2714)), { abs: -134, pct: -134 / 2714 * 100 });
  assert.equal(M.mpChange(100, 0).pct, null);
  assert.equal(M.mpChange(null, 100), null); assert.equal(M.mpChange(100, NaN), null);
});

const tile = (v1, v2, now = 2714.42) => ({ nowValue: now, v1, v2 });
test('each projection comes from its own model line; stale or missing readings are not projections', () => {
  const t = tile({ p50: 2580, state: 'ok' }, { p50: 2820, state: 'ok' });
  const p1 = M.mpProjection(t, 'v1'), p2 = M.mpProjection(t, 'v2');
  assert.equal(p1.value, 2580); assert.equal(p2.value, 2820);
  assert.ok(Math.abs(p1.change.abs - (2580 - 2714.42)) < 1e-9); assert.equal(p1.baselineOnly, false);
  assert.equal(M.mpProjection(tile({ p50: 2600, state: 'stale' }, null), 'v1').available, false);
  assert.match(M.mpProjection(tile({ p50: 2600, state: 'stale' }, null), 'v1').reason, /36 h/);
  assert.equal(M.mpProjection(tile({ p50: 2600, state: 'no_reading' }, null), 'v1').available, false);
  assert.equal(M.mpProjection(tile({ p50: null, state: 'ok' }, null), 'v1').available, false);
  assert.equal(M.mpProjection(null, 'v1').available, false);
  const ins = M.mpProjection(tile(null, { p50: 2700, state: 'insufficient' }), 'v2');
  assert.equal(ins.available, true); assert.equal(ins.baselineOnly, true);   // documented fallback, flagged
});

test('AI Proposal: the arithmetic mean of V1 and V2 (tested on its own), change against the current value', () => {
  const p1 = { available: true, value: 2580 }, p2 = { available: true, value: 2820 };
  const avg = M.mpAverage(p1, p2, 2714.42);
  assert.equal(avg.value, 2700);
  assert.ok(Math.abs(avg.change.abs - (2700 - 2714.42)) < 1e-9);
  assert.ok(Math.abs(avg.change.pct - (2700 - 2714.42) / 2714.42 * 100) < 1e-9);
  assert.equal(M.mpAverage({ available: true, value: 1 }, { available: true, value: 4 }, 2).value, 2.5);
  assert.equal(M.mpAverage({ available: true, value: 1, baselineOnly: true }, p2, 2714).baselineOnly, true);
});

test('AI Proposal is never fabricated from one model or without a current value', () => {
  const p = { available: true, value: 2580 }, none = { available: false, reason: 'x' };
  assert.deepEqual(plain(M.mpAverage(none, p, 2714)), { available: false, reason: 'V1 projection unavailable' });
  assert.deepEqual(plain(M.mpAverage(p, none, 2714)), { available: false, reason: 'V2 projection unavailable' });
  assert.equal(M.mpAverage(null, p, 2714).available, false);
  assert.equal(M.mpAverage(p, p, null).available, false);
});

test('coverage: asset-level, by value; assets without a model are named', () => {
  const h = [{ asset: 'BTC', qty: 0.5, price: 70000 }, { asset: 'ETH', qty: 4, price: 3000 }, { asset: 'NEWT', qty: 100, price: 12 }];
  const c = M.mpCoverage(h, ['NEWT']);
  assert.equal(c.assets, 3); assert.equal(c.modelledAssets, 2); assert.deepEqual(plain(c.fixed), ['NEWT']);
  assert.ok(Math.abs(c.share - 47000 / 48200) < 1e-12);
  assert.equal(M.mpCoverage(h, []).share, 1);
  assert.equal(M.mpCoverage([], []).share, null);
});

test('V1 30-day trend as V1 computes it; fewer than 30 closes -> unknown', () => {
  const closes = {}; for(let i = 0; i < 40; i++) closes['2026-10-' + String(i + 1).padStart(2, '0').slice(-2)] = 100;
  const c = {}; for(let i = 0; i < 40; i++){ const d = new Date(Date.UTC(2026, 9, 1) + i * 86400000).toISOString().slice(0, 10); c[d] = 100 + i; }
  assert.ok(Math.abs(M.mpTrend30(c, 80) - (80 - 110) / 110 * 100) < 1e-9);   // px[len-30] = the 11th close = 110
  assert.equal(M.mpTrend30({ '2026-11-01': 1 }, 2), null);
  assert.equal(M.mpTrend30(c, null), null);
});

test('Market Bottom: V1 score and V1 stages; falling rule; stale; missing is unavailable, never 0', () => {
  const r = (score, ts = NOW - H) => ({ ok: true, data: { ok: true, available: true, score, ts } });
  assert.deepEqual([82, 70, 69, 50, 49, 30, 29].map((s) => M.mpBottomModel(r(s), 0, NOW).stage),
    ['Extreme Capitulation', 'Extreme Capitulation', 'High Bottom Probability', 'High Bottom Probability', 'Early Bottom Setup', 'Early Bottom Setup', 'No Bottom Signal Detected']);
  const f = M.mpBottomModel(r(82), -15, NOW);
  assert.equal(f.stage, 'Early Bottom Setup · price still falling'); assert.equal(f.tone, 'warn'); assert.equal(f.falling, true);
  assert.equal(M.mpBottomModel(r(40), -15, NOW).stage, 'Early Bottom Setup');   // the rule applies only from 50
  assert.equal(M.mpBottomModel(r(82), null, NOW).trendKnown, false);
  assert.equal(M.mpBottomModel(r(60, NOW - 40 * H), 0, NOW).stale, true);
  for(const bad of [null, { ok: false, error: 'HTTP 503' }, { ok: true, data: { ok: true, available: false, reason: 'none' } }, { ok: true, data: { ok: true, available: true, score: null } }]){
    const m = M.mpBottomModel(bad, 0, NOW); assert.equal(m.available, false); assert.equal(m.score, undefined);
  }
  for(const s of [0, 30, 82, 100]) assert.ok(!/confirm/i.test(M.mpBottomModel(r(s), -20, NOW).stage));
});

test('currency: USD as is; EUR with the ECB rate (USD per EUR); EUR without a rate is not shown', () => {
  assert.equal(M.mpMoney(2700, 'USD', 1.1), '$2,700');
  assert.equal(M.mpMoney(2750, 'EUR', 1.1), '€2,500');
  assert.equal(M.mpMoney(2750, 'EUR', null), '—'); assert.equal(M.mpMoney(2750, 'EUR', 0), '—');
  assert.equal(M.mpMoney(null, 'USD', 1.1), '—');
  assert.equal(M.mpSigned(-134, 'USD', 1.1), '−$134'); assert.equal(M.mpSigned(106, 'EUR', 1.06), '+€100');
  assert.equal(M.mpPct(-4.96), '−4.96%'); assert.equal(M.mpPct(3.891), '+3.89%'); assert.equal(M.mpPct(null), '—');
});

test('gauge: needle only with a score; accessible label', () => {
  assert.match(M.mpGaugeSvg(32, 'V1 sentiment 32 of 100', 'g1'), /<line /);
  assert.doesNotMatch(M.mpGaugeSvg(null, 'unavailable', 'g1'), /<line /);
  assert.match(M.mpGaugeSvg(68, 'V2', 'g2'), /aria-label="V2"/);
});

test('page wiring: Market signals sit below the hero on Holdings (QUI-18 PR 5a), read only GET routes, no illustrative figures', () => {
  assert.match(SRC, /renderMarketPulse\(!!A\); renderPfBtc\(\)/);
  const hero = SRC.indexOf('<section id="pfHero"'), kpis = SRC.indexOf('<div id="pfKpis"'), sec = SRC.indexOf('<section id="mpSection"');
  assert.ok(hero > 0 && hero < kpis && kpis < sec);
  const r = SRC.slice(SRC.indexOf('// ---- Market Pulse render (Portfolio'), SRC.indexOf('// ---- Live BTC price for the forecast-vs-actual charts'));
  assert.ok(r.length > 1000);
  assert.doesNotMatch(r, /method:\s*'(POST|PUT|DELETE|PATCH)'/);
  assert.match(r, /\/api\/market-pulse\/bottom/);
  assert.doesNotMatch(r, /78%|Illustrative|confidence:/i);
  assert.match(r, /mpClassify|s\.cls/);
});
