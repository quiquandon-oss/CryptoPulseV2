// Beginner view of Market Intelligence and Sentiment V3 (OD-27): pure view models. Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = SRC.indexOf('// ---- BEGIN view-model helpers'), b = SRC.indexOf('// ---- END view-model helpers ----');
const ctx = vm.createContext({});
vm.runInContext(SRC.slice(a, b) + '\nthis.api = { bgZone, bgLines, bgAgreement, gmSimpleModel, sv3SimpleModel, gmMarketModel, gmPredictionRows, sv3ComparisonModel, BG_MOOD, BG_SENT, BG_MOOD_TEXT };', ctx);
const B = ctx.api;
const plain = (v) => JSON.parse(JSON.stringify(v));
const CMC = JSON.parse(readFileSync(new URL('./fixtures/cmc-api-2026-11-22.json', import.meta.url), 'utf8'));
const SV3 = JSON.parse(readFileSync(new URL('./fixtures/sv3-api-synthetic.json', import.meta.url), 'utf8'));
const NOW = CMC.market.generated_ts + 60000;

test('zones: the five cuts are 25 / 45 / 55 / 75 and a missing score has no zone (never neutral by default)', () => {
  assert.deepEqual([0, 24.9, 25, 44.9, 45, 55, 55.1, 75, 75.1, 100].map((v) => B.bgZone(v).i), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(B.bgZone(8).mood, 'Extreme fear'); assert.equal(B.bgZone(8).sent, 'Strongly bearish'); assert.equal(B.bgZone(60).sent, 'Bullish');
  for (const v of [null, undefined, NaN, 'x']) assert.equal(B.bgZone(v), null);
  assert.equal(B.BG_MOOD_TEXT.length, 5); assert.equal(B.BG_MOOD.length, 5); assert.equal(B.BG_SENT.length, 5);
});

test('line geometry: shared scales, flat series stay visible, fewer than two points gives nothing', () => {
  const g = B.bgLines([{ key: 'a', color: '#1', points: [{ x: 0, y: 10 }, { x: 10, y: 20 }] }, { key: 'b', color: '#2', points: [{ x: 0, y: 12 }, { x: 10, y: 14 }] }], 100, 50, 0);
  assert.equal(g.lines.length, 2); assert.match(g.lines[0].d, /^M0\.0 /); assert.ok(g.y0 < 10 && g.y1 > 20);
  assert.ok(g.sy(20) < g.sy(10));                                   // up is up
  const flat = B.bgLines([{ key: 'a', color: '#1', points: [{ x: 0, y: 40 }, { x: 5, y: 40 }] }], 100, 50, 0);
  assert.ok(flat.y1 > flat.y0);
  assert.equal(B.bgLines([{ key: 'a', points: [{ x: 1, y: 1 }] }]), null);
  assert.equal(B.bgLines([]), null);
  const gaps = B.bgLines([{ key: 'a', color: '#1', points: [{ x: 0, y: 1 }, { x: 1, y: null }, { x: 2, y: 3 }, { x: NaN, y: 4 }] }], 100, 50, 0);
  assert.equal(gaps.lines[0].n, 2);                                  // gaps stay gaps: invalid points are dropped, never filled
  const fixed = B.bgLines([{ key: 'a', color: '#1', points: [{ x: 0, y: 30 }, { x: 1, y: 40 }] }], 100, 50, 0, [0, 100]);
  assert.equal(fixed.y0, 0); assert.equal(fixed.y1, 100);
});

test('forecast agreement: all up, all down, split, none, one model; the market move is added in words', () => {
  const row = (k, t, c, m = 0.5) => ({ symbol: 'BTC', knn: k && { dir: k, pUp: 0.53 }, timesfm: t && { dir: t, ret: 1.75 }, chronos: c && { dir: c, ret: 2.2 }, cmcPct24: m });
  const up = B.bgAgreement(row('UP', 'UP', 'UP'));
  assert.equal(up.tone, 'good'); assert.match(up.verdict, /^All 3 AI models point UP\./); assert.match(up.verdict, /up 0\.50%/);
  const down = B.bgAgreement(row('DOWN', 'DOWN', 'DOWN', -1.2));
  assert.equal(down.tone, 'bad'); assert.match(down.verdict, /All 3 AI models point DOWN/); assert.match(down.verdict, /down 1\.20%/);
  const split = B.bgAgreement(row('UP', 'DOWN', 'UP'));
  assert.equal(split.tone, 'warn'); assert.match(split.verdict, /2 models point up and 1 points down: they disagree/);
  const one = B.bgAgreement(row(null, 'UP', null));
  assert.match(one.verdict, /The one available AI model points UP/); assert.equal(one.n, 1); assert.equal(one.models[0].extra, 'no forecast');
  const none = B.bgAgreement(row(null, null, null, null));
  assert.equal(none.tone, 'neutral'); assert.match(none.verdict, /No forecast is available/); assert.doesNotMatch(none.verdict, /Bitcoin is/);
  assert.equal(B.bgAgreement(null).state, 'unavailable');
  assert.match(B.bgAgreement(row('UP', 'UP', 'UP', 0)).verdict, /Bitcoin is flat/);
  assert.equal(up.models.map((m) => m.key).join(), 'knn,timesfm,chronos');
});

test('Market model from the recorded CoinMarketCap responses: mood, trend, tiles, movers and agreement', () => {
  const m = B.gmMarketModel({ ok: true, data: CMC.market }, NOW);
  const S = B.gmSimpleModel(m, B.gmPredictionRows({ ok: true, data: CMC.assets }), CMC.history_24H, m.movers);
  assert.equal(S.state, 'ok');
  assert.equal(S.mood.value, 8); assert.equal(S.mood.zone.i, 0); assert.equal(S.mood.label, 'Extreme fear'); assert.match(S.mood.text, /very nervous/);
  assert.equal(S.trend.regime.label, 'Mixed'); assert.equal(S.trend.regime.i, 1);
  assert.ok(Math.abs(S.trend.change24 - CMC.market.overview.total_market_cap_change_24h_pct) < 1e-9);
  assert.equal(S.cap.value, '$2.08T');
  assert.ok(S.cap.spark && S.cap.spark.lines[0].n > 10);
  assert.ok(Math.abs(S.dominance.btc + S.dominance.eth + S.dominance.others - 100) < 1e-6);
  const o = CMC.market.overview;
  assert.ok(Math.abs(S.volume.prior * (1 + o.total_volume_change_24h_pct / 100) - o.total_volume_24h) < 1);   // prior = today / (1 + change)
  assert.match(S.volume.read, /Quieter than the day before/);
  assert.equal(S.breadth.adv, 55); assert.equal(S.breadth.dec, 32); assert.equal(S.breadth.n, 87); assert.ok(Math.abs(S.breadth.advShare - 55 / 87) < 1e-9);
  assert.match(S.altseason.read, /In between/);
  assert.equal(S.movers.gainers.length, 5); assert.equal(Math.max(...S.movers.gainers.map((x) => x.width)), 100);
  assert.ok(S.movers.gainers.every((x) => x.pct > 0) && S.movers.losers.every((x) => x.pct < 0));
  assert.equal(S.agree.models.length, 3); assert.ok(['good', 'bad', 'warn'].includes(S.agree.tone));
  assert.match(S.agree.verdict, /Bitcoin is (up|down|flat)/);
});

test('Market model: missing data is unavailable, never zero or a default mood', () => {
  const m = B.gmMarketModel({ ok: true, data: { ...CMC.market, intelligence: { ...CMC.market.intelligence, sentiment: {} }, overview: { ...CMC.market.overview, total_volume_change_24h_pct: null, eth_dominance: null } } }, NOW);
  const S = B.gmSimpleModel(m, [], null, null);
  assert.equal(S.mood.value, null); assert.equal(S.mood.zone, null); assert.match(S.mood.text, /not available/);
  assert.equal(S.volume.change, null); assert.equal(S.volume.prior, null); assert.equal(S.volume.read, '');
  assert.equal(S.dominance.eth, null); assert.equal(S.dominance.others, null);
  assert.equal(S.altseason.index, null); assert.equal(S.cap.spark, null);
  assert.equal(S.agree.state, 'unavailable');
  const down = B.gmSimpleModel(B.gmMarketModel({ ok: false, error: 'HTTP 503' }, NOW), [], null, null);
  assert.equal(down.state, 'error'); assert.match(down.message, /unavailable/);
  assert.equal(B.gmSimpleModel(null, [], null, null).state, 'loading');
  assert.equal(B.gmSimpleModel(B.gmMarketModel({ ok: true, data: { ...CMC.market, overview: { ...CMC.market.overview, total_volume_change_24h_pct: -100 } } }, NOW), [], null, null).volume.prior, null);
});

test('Sentiment V3 model from the generated fixture: headline, comparison, markers, rings, dots, topics', () => {
  const res = { ok: true, data: SV3.latest };
  const t0 = SV3.latest.latest.decision_ts + 60000;
  const cmp = B.sv3ComparisonModel({ ok: true, data: SV3.comparison_24h }, t0);
  const S = B.sv3SimpleModel(res, cmp, t0);
  assert.equal(S.state, 'ok');
  const L = SV3.latest.latest;
  assert.equal(S.v3, L.sentiment_score); assert.equal(S.v2, L.v2_sentiment_score);
  assert.equal(S.zone.i, B.bgZone(L.sentiment_score).i);
  assert.match(S.headline, /^Sentiment V3 reads (strongly )?(bearish|neutral|bullish) \(\d+ out of 100\)$/);
  assert.deepEqual(plain(S.markers.map((x) => x.key).sort()), ['v1', 'v2', 'v3']);
  assert.ok(Math.abs(S.delta - (L.sentiment_score - L.v2_sentiment_score)) < 0.011);
  assert.match(S.cmcMove, /barely changed|moved the score (up|down) by/);
  assert.match(S.compare, /^That is /);
  assert.equal(S.confidence, L.confidence); assert.equal(S.coverage, L.evidence_coverage);
  assert.equal(S.cmcDots.length, 7); assert.equal(S.cmcFresh, S.cmcDots.filter((d) => d.fresh).length);
  assert.ok(S.families.length >= 5 && S.families.every((f, i, arr) => i === 0 || Math.abs(arr[i - 1].diff) >= Math.abs(f.diff)));   // largest push first
  assert.ok(S.families.some((f) => f.cmc));
  assert.equal(S.forecasts.length, 4);
  assert.ok(S.chart && S.chart.lines.map((l) => l.key).join() === 'v1,v2,v3');
});

test('Sentiment V3 model: no comparison, no V2 score, not deployed, empty and error states stay honest', () => {
  const res = { ok: true, data: SV3.latest };
  const noCmp = B.sv3SimpleModel(res, null);
  assert.equal(noCmp.chart, null); assert.deepEqual(plain(noCmp.markers.map((x) => x.key).sort()), ['v2', 'v3']);     // V1 only when its history is loaded
  const noV2 = B.sv3SimpleModel({ ok: true, data: { ...SV3.latest, latest: { ...SV3.latest.latest, v2_sentiment_score: null } } }, null);
  assert.equal(noV2.delta, null); assert.equal(noV2.cmcMove, ''); assert.deepEqual(plain(noV2.markers.map((x) => x.key)), ['v3']);
  assert.equal(B.sv3SimpleModel({ ok: false, status: 404, error: 'not_found' }, null).state, 'not_deployed');
  assert.equal(B.sv3SimpleModel({ ok: true, data: { ...SV3.latest, latest: null } }, null).state, 'empty');
  assert.equal(B.sv3SimpleModel({ ok: false, error: 'HTTP 503' }, null).state, 'error');
  assert.equal(B.sv3SimpleModel(null, null).state, 'loading');
  const noScore = B.sv3SimpleModel({ ok: true, data: { ...SV3.latest, latest: { ...SV3.latest.latest, sentiment_score: null } } }, null);
  assert.equal(noScore.zone, null); assert.match(noScore.headline, /no score/);
});

test('page wiring: Simple is the default, both views carry the switch, nothing in the beginner layer writes', () => {
  assert.match(SRC, /function mktMode\(\)[^]*?return v === 'detailed' \? 'detailed' : 'simple';/);
  for (const id of ['gmModeBar', 'gmSimple', 'sv3ModeBar', 'sv3Simple']) assert.match(SRC, new RegExp(`id="${id}"`));
  assert.match(SRC, /#view-cmc\.mode-simple > \.mk-detail, #view-sv3\.mode-simple > \.mk-detail \{ display: none !important; \}/);
  const r = SRC.slice(SRC.indexOf('// ---- Beginner view (OD-27): renderers'), SRC.indexOf('// ---- Market Pulse (top of Portfolio'));
  assert.doesNotMatch(r, /method:\s*'(POST|PUT|DELETE|PATCH)'/); assert.doesNotMatch(r, /fetch\(|getJson\(/);   // reads only what the detailed view already loaded
  assert.match(r, /CoinMarketCap\.com/); assert.match(r, /not affiliated/); assert.match(r, /not financial advice/);
  assert.match(r, /We do not claim V3 is more accurate/);
});
