// Market Intelligence (CoinMarketCap integration): pure view-model helpers. Run: node --test tests/*.test.mjs
// Fixture: real /api/cmc/* responses recorded 2026-11-22 (tests/fixtures/cmc-api-2026-11-22.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = SRC.indexOf('// ---- BEGIN view-model helpers'), b = SRC.indexOf('// ---- END view-model helpers ----');
const ctx = vm.createContext({});
vm.runInContext(SRC.slice(a, b) + '\nthis.api = { gmFreshness, gmUsd, gmPct, gmMarketModel, gmPredictionRows, gmUsageModel, gmGaugeSvg, gmLabel, GM_RANGES, CHART_PRESETS };', ctx);
const M = ctx.api;
const plain = (v) => JSON.parse(JSON.stringify(v));
const FX = JSON.parse(readFileSync(new URL('./fixtures/cmc-api-2026-11-22.json', import.meta.url), 'utf8'));

test('freshness: fetched now = LIVE, stored within TTL = CACHED, history = HISTORICAL, past TTL = STALE, nothing = UNAVAILABLE', () => {
  assert.equal(M.gmFreshness({ state: 'live', cache: 'miss' }).label, 'LIVE');
  assert.equal(M.gmFreshness({ state: 'live', cache: 'd1' }).label, 'CACHED');
  assert.equal(M.gmFreshness({ state: 'live', cache: 'memo' }).label, 'CACHED');
  assert.equal(M.gmFreshness({ state: 'historical', cache: 'miss' }).label, 'HISTORICAL');
  assert.equal(M.gmFreshness({ state: 'stale', cache: 'd1' }).label, 'STALE');
  assert.equal(M.gmFreshness({ state: 'unavailable' }).label, 'UNAVAILABLE');
  assert.equal(M.gmFreshness(null).label, 'UNAVAILABLE');
  // stale is never shown as live
  assert.notEqual(M.gmFreshness({ state: 'stale', cache: 'miss' }).label, 'LIVE');
});

test('the recorded fixture viewed hours later is STALE (age check), never LIVE', () => {
  const m = M.gmMarketModel({ ok: true, data: FX.market }, FX.market.generated_ts + 3 * 3600e3);
  assert.equal(m.tiles[0].fresh.label, 'STALE');
  assert.equal(m.stale, true);
});

test('freshness is recomputed from fetched_ts + ttl_ms: an edge-cached copy never stays LIVE past its TTL', () => {
  const N = 1795370000000;
  assert.equal(M.gmFreshness({ state: 'live', cache: 'miss', fetched_ts: N - 30e3, ttl_ms: 900e3 }, N).label, 'LIVE');
  assert.equal(M.gmFreshness({ state: 'live', cache: 'miss', fetched_ts: N - 300e3, ttl_ms: 900e3 }, N).label, 'CACHED');
  assert.equal(M.gmFreshness({ state: 'live', cache: 'miss', fetched_ts: N - 960e3, ttl_ms: 900e3 }, N).label, 'STALE');
  assert.equal(M.gmFreshness({ state: 'historical', cache: 'd1', fetched_ts: N - 13 * 3600e3, ttl_ms: 12 * 3600e3 }, N).label, 'STALE');
  assert.equal(M.gmFreshness({ state: 'live', cache: 'd1' }, N).label, 'CACHED');   // no timestamps: no guess, label as given
});

test('formatting: compact USD, signed percent and pp; missing values render as a dash, never 0', () => {
  assert.equal(M.gmUsd(2080159810089.76), '$2.08T');
  assert.equal(M.gmUsd(61914263273.21), '$61.9B');
  assert.equal(M.gmUsd(60794.7), '$60,795');
  assert.equal(M.gmUsd(8.7787), '$8.78');
  assert.equal(M.gmUsd(null), '—');
  assert.equal(M.gmPct(0.8387), '+0.84%');
  assert.equal(M.gmPct(-4.87), '−4.87%');
  assert.equal(M.gmPct(0.0763, 2, ' pp'), '+0.08 pp');
  assert.equal(M.gmPct(undefined), '—');
});

test('market model from the recorded real response: four tiles with freshness, regime, movers, provenance', () => {
  const m = M.gmMarketModel({ ok: true, data: FX.market }, FX.market.generated_ts + 1000);
  assert.equal(m.state, 'ok');
  assert.deepEqual(plain(m.tiles.map((t) => t.key)), ['mcap', 'dom', 'vol', 'fng']);
  assert.equal(m.tiles[0].value, '$2.08T');
  assert.equal(m.tiles[1].value, '58.8%');
  assert.equal(m.tiles[3].value, '8');
  assert.equal(m.tiles[0].fresh.label, 'LIVE');
  assert.equal(m.regime.value, 'neutral_mixed');
  assert.equal(m.regime.confidence, null);
  assert.equal(m.movers.gainers.length, 5);
  assert.equal(m.provenance.length, 6);
  assert.equal(m.stale, false);
  assert.match(m.attribution, /CoinMarketCap/);
});

test('market model: disabled and error states say so and keep the rest of CryptoPulse unaffected', () => {
  const d = M.gmMarketModel({ ok: false, error: 'x', data: { ok: false, enabled: false, state: 'disabled', reason: 'switched off (CMC_ENABLED = "0")' } });
  assert.equal(d.state, 'disabled');
  assert.match(d.message, /switched off/);
  const e = M.gmMarketModel({ ok: false, error: 'HTTP 503' });
  assert.equal(e.state, 'error');
  assert.match(e.message, /unaffected/);
  assert.equal(M.gmMarketModel(null).state, 'loading');
});

test('market model: a damaged response keeps missing values missing (no invented numbers)', () => {
  const data = structuredClone(FX.market);
  data.overview = null;
  data.provenance[0] = { ...data.provenance[0], state: 'unavailable', error: 'http_5xx' };
  const m = M.gmMarketModel({ ok: true, data }, FX.market.generated_ts + 1000);
  assert.equal(m.tiles[0].value, '—');
  assert.equal(m.tiles[0].fresh.label, 'UNAVAILABLE');
  assert.deepEqual(plain(m.unavailable), ['global_latest']);
});

test('prediction rows: each model separately, last resolved window with both sources; missing models are labelled', () => {
  const rows = plain(M.gmPredictionRows({ ok: true, data: FX.assets }));
  assert.deepEqual(rows.map((r) => r.symbol), ['BTC', 'ETH', 'LINK']);
  const btc = rows[0];
  assert.equal(btc.knn.dir, 'DOWN');
  assert.ok(btc.chronos && btc.chronos.dir);
  assert.equal(btc.window.outcome, 'miss');
  assert.equal(btc.window.agree, true);
  assert.equal(typeof btc.window.gap, 'number');
  assert.equal(rows[1].chronos, null);              // Chronos-2 is BTC only
  assert.equal(rows[1].window.outcome, 'hit');
  assert.ok(btc.venue && btc.venue.spread_bps != null);
  assert.deepEqual(plain(M.gmPredictionRows({ ok: false })), []);
});

test('usage model: Worker ledger and CMC account counters shown side by side, ceilings included', () => {
  const u = M.gmUsageModel({ ok: true, data: FX.status });
  assert.equal(u.state, 'ok');
  assert.equal(u.health, 'OK');
  assert.equal(u.dailyCap, 300);
  assert.equal(u.monthlyCap, 9000);
  assert.equal(u.today, 17);
  assert.equal(u.plan.credit_limit_monthly, 15000);
  assert.equal(M.gmUsageModel(null).state, 'error');
});

test('chart ranges: shared preset keys, 24H first; the longest range says what it is (3 months), never "All"', () => {
  assert.deepEqual(plain(M.GM_RANGES.map((r) => r.key)), ['24H', '7D', '1M', 'ALL']);
  assert.deepEqual(plain(M.GM_RANGES.map((r) => r.label)), ['24H', '7D', '1M', 'Available (3M)']);
  assert.ok(!M.GM_RANGES.some((r) => r.label === 'All'));
  // the shared standard itself is untouched for every other chart
  assert.deepEqual(plain(M.CHART_PRESETS.map((p) => p.label)), ['24H', '7D', '1M', 'All']);
  assert.match(SRC, /function gmBackendRange\(key\)\{ return key === 'ALL' \? '3M' : key; \}/);
  assert.match(SRC, /enableChartFullscreen\('gmChart'/);
});

test('fear & greed gauge: drawn arc only for a valid 0-100 value', () => {
  assert.match(M.gmGaugeSvg(8), /stroke="#FF6B6B"/);
  assert.equal((M.gmGaugeSvg(null).match(/<path/g) || []).length, 1);
  assert.equal((M.gmGaugeSvg(140).match(/<path/g) || []).length, 1);
});

test('security and governance: the page never holds a CMC key and reads CMC only through the Worker', () => {
  assert.doesNotMatch(SRC, /X-CMC_PRO_API_KEY|CMC_PRO_API_KEY|pro-api\.coinmarketcap\.com\/v/);
  assert.match(SRC, /WORKER_URL \+ '\/api\/cmc\/market'/);
  assert.match(SRC, /not<\/b> an input to any CryptoPulse prediction/);
});

test('CMC Commercial Terms attribution: exact wording, hyperlink to coinmarketcap.com, on every CMC section; no logo; non-endorsement stated', () => {
  const v = SRC.slice(SRC.indexOf('<div id="view-cmc"'), SRC.indexOf('<div id="view-sv3"'));   // Sentiment V3 has its own check (tests/sv3.test.mjs)
  const links = v.match(/<a [^>]*href="https:\/\/coinmarketcap\.com"[^>]*>Data provided by CoinMarketCap\.com<\/a>/g) || [];
  assert.equal(links.length, 7);
  assert.ok(links.every((l) => /rel="noopener noreferrer"/.test(l)));
  for (const id of ['gmAttrTop', 'gmChartBox', 'gmMovers', 'gmPred', 'gmDiv', 'gmInd', 'gmRegime']) assert.ok(v.includes(`id="${id}"`));
  assert.match(v, /not affiliated with, sponsored by or endorsed by CoinMarketCap/);
  assert.doesNotMatch(v, /s2\.coinmarketcap\.com\/static\/img\/coinmarketcap|cmc[-_]?logo/i);
});
