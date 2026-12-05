// Unit tests for QUI-18 PR 5a (Portfolio › Holdings, Aurora). Synthetic data only.
// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = SRC.indexOf('// ---- BEGIN view-model helpers'), b = SRC.indexOf('// ---- END view-model helpers ----');
const ctx = vm.createContext({});
vm.runInContext(SRC.slice(a, b) + '\nthis.api = { pfDailyHistory, pfCompute, pfBeMove, pfBeMoveText, pfCoinRows, pfHeroAxis, pfHeroSeries, pfHeroCones, pjChartSeries, PF_GAP_MS };', ctx);
const H = ctx.api;
const plain = (v) => JSON.parse(JSON.stringify(v));
const D = (d) => Date.parse(d + 'T00:00:00Z');

// Ledger: a USD buy of BTC on day 1, a second USD buy on day 2, an EUR buy of ETH on day 3 (no FX rate: cost unknown).
const STORE = { accounts: [{ id: 'a', name: 'Exchange' }], snapshots: [], txs: [
  { id: 't1', account_id: 'a', type: 'buy', asset: 'BTC', qty: 0.01, price: 90000, price_ccy: 'USD', ts: D('2026-07-01') + 3600000 },
  { id: 't2', account_id: 'a', type: 'buy', asset: 'BTC', qty: 0.01, price: 80000, price_ccy: 'USD', ts: D('2026-07-02') + 3600000 },
  { id: 't3', account_id: 'a', type: 'buy', asset: 'ETH', qty: 1, price: 2000, price_ccy: 'EUR', ts: D('2026-07-03') + 3600000 },
] };
const PRICES = { BTC: { '2026-07-01': 91000, '2026-07-02': 79000, '2026-07-03': 85000, '2026-07-04': 86000 }, ETH: { '2026-07-03': 2100 } };

test('P1-b: daily history adds costUsd and costComplete; the four existing fields are unchanged', () => {
  const h = plain(H.pfDailyHistory(STORE, PRICES, '2026-07-04'));
  // Existing output, value for value, as before the P1-b change (ts, totalUsd, complete, source).
  assert.deepEqual(h.map((x) => [x.ts, x.totalUsd, x.complete, x.source]), [
    [D('2026-07-01') + 12 * 3600000, 0.01 * 91000, true, 'daily'],
    [D('2026-07-02') + 12 * 3600000, 0.02 * 79000, true, 'daily'],
    [D('2026-07-03') + 12 * 3600000, 0.02 * 85000 + 2100, true, 'daily'],
    [D('2026-07-04') + 12 * 3600000, 0.02 * 86000, false, 'daily'],   // no ETH price on 07-04: partial subtotal, not zero
  ]);
  assert.deepEqual(Object.keys(h[0]), ['ts', 'totalUsd', 'complete', 'costUsd', 'costComplete', 'source']);
});

test('P1-b: cost basis is complete while every buy has a USD cost, and incomplete after a buy with no FX rate', () => {
  const h = plain(H.pfDailyHistory(STORE, PRICES, '2026-07-04'));
  assert.deepEqual(h.map((x) => [x.costUsd, x.costComplete]), [[900, true], [1700, true], [1700, false], [1700, false]]);
  // the same figure pfCompute gives for the ledger up to that day
  const m = H.pfCompute({ ...STORE, txs: STORE.txs.slice(0, 2) }, { BTC: 79000 }, null);
  assert.equal(h[1].costUsd, m.totals.costUsd.value);
  assert.equal(h[1].costComplete, m.totals.costUsd.complete);
});

test('P1-b: a reversal voids its buy in the cost basis on every day', () => {
  const s = { ...STORE, txs: [...STORE.txs.slice(0, 2), { id: 'rv', type: 'reversal', reverses_id: 't2', ts: D('2026-07-10') }] };
  const h = plain(H.pfDailyHistory(s, PRICES, '2026-07-02'));
  assert.deepEqual(h.map((x) => [x.totalUsd, x.costUsd, x.costComplete]), [[910, 900, true], [790, 900, true]]);
});

// ---- PR 5a display helpers ----
test('break-even move: same formula and text as Planning\'s "Move needed" column; unknown is "—"', () => {
  const planning = (avg, price) => (price === null || avg === null ? '—' : ((avg / price - 1) * 100 >= 0 ? '+' : '') + ((avg / price - 1) * 100).toFixed(1) + '%');   // index.html renderPfPlanning
  for (const [avg, price] of [[13.52, 8.5924], [97216.21, 60034.5], [2224.88, 1683.25], [50, 60], [10, 10]]) assert.equal(H.pfBeMoveText(H.pfBeMove(avg, price)), planning(avg, price));
  assert.equal(H.pfBeMoveText(H.pfBeMove(null, 10)), '—');
  assert.equal(H.pfBeMoveText(H.pfBeMove(10, null)), '—');
  assert.equal(H.pfBeMoveText(H.pfBeMove(10, 0)), '—');
});

test('coin rows: figures are pfCompute\'s; share of value; bar markers; a missing price is never zero', () => {
  const m = H.pfCompute(STORE, { BTC: 60000, ETH: 2100 }, 1.1);
  const rows = plain(H.pfCoinRows(m.positions, m.accounts));
  const btc = rows.find((r) => r.asset === 'BTC'), p = m.positions.find((x) => x.asset === 'BTC');
  assert.equal(btc.valueUsd, p.valueUsd); assert.equal(btc.avgCostUsd, p.avgCostUsd); assert.equal(btc.costUsd, p.costUsd); assert.equal(btc.unrealizedUsd, p.unrealizedUsd);
  assert.equal(btc.pnlPct, p.unrealizedUsd / p.costUsd * 100);
  assert.ok(Math.abs(rows.reduce((s, r) => s + (r.share || 0), 0) - 1) < 1e-9);
  assert.equal(btc.bar.up, false); assert.ok(btc.bar.now < btc.bar.avg && btc.bar.avg < 100);
  const eth = rows.find((r) => r.asset === 'ETH');
  assert.equal(eth.avgCostUsd, null, 'EUR buy without FX: average cost unknown'); assert.equal(eth.beMove, null); assert.equal(eth.bar.avg, null);
  const np = plain(H.pfCoinRows(H.pfCompute(STORE, {}, null).positions, []));
  assert.ok(np.every((r) => r.price === null && r.share === null && r.bar.now === null));
  assert.ok(np.every((r) => r.valueUsd === null), 'no price: no value, not $0');
});

test('hero series: partial day keeps its subtotal; total unavailable = no point; >3-day gap not joined; invested only when complete', () => {
  const now = D('2026-07-20'), ax = H.pfHeroAxis(D('2026-07-01'), now, true);
  const pts = [
    { ts: D('2026-07-01') + 12 * 3600000, totalUsd: 1000, complete: true, costUsd: 900, costComplete: true },
    { ts: D('2026-07-02') + 12 * 3600000, totalUsd: 400, complete: false, costUsd: 900, costComplete: true },     // partial subtotal
    { ts: D('2026-07-03') + 12 * 3600000, totalUsd: null, complete: false, costUsd: 900, costComplete: true },    // total unavailable
    { ts: D('2026-07-09') + 12 * 3600000, totalUsd: 1100, complete: true, costUsd: 1700, costComplete: false },   // 7 days later; cost unknown
    { ts: now - 1000, totalUsd: 1200, complete: true }].map((p) => ('costUsd' in p ? { ...p, source: 'daily' } : p));                                                          // live point (no cost)
  const hs = plain(H.pfHeroSeries(pts, ax, { value: 1700, complete: true }));
  assert.deepEqual(hs.value.map((p) => [p.y, p.partial, p.gapBefore]), [[1000, false, false], [400, true, false], [1100, false, true], [1200, false, true]]);
  assert.equal(hs.partialDays, 1);
  assert.deepEqual(hs.value.map((p) => p.live), [false, false, false, true], 'only the live point is today\'s');
  assert.deepEqual(hs.invested.map((p) => p.y), [900, 900, null, 1700]);   // the day without a total has no point at all
  assert.ok(hs.value.every((p) => p.x >= 0 && p.x <= ax.split));
  assert.equal(H.pfHeroSeries(pts, ax, { value: 1700, complete: false }).invested.length, 3, 'incomplete cost today: no invested point today');
});

test('hero series on real history: a day with no price for any held asset (incomplete $0) has no point; a positive partial subtotal stays', () => {
  // BTC and ETH held from 07-03. 07-04: only BTC priced (partial). 07-05: no price for any held asset. 07-06: both priced.
  const prices = { BTC: { ...PRICES.BTC, '2026-07-06': 87000 }, ETH: { '2026-07-03': 2100, '2026-07-06': 2200 } };
  const h = plain(H.pfDailyHistory(STORE, prices, '2026-07-06'));
  const d5 = h.find((x) => x.ts === D('2026-07-05') + 12 * 3600000);
  assert.deepEqual([d5.totalUsd, d5.complete], [0, false], 'the real data path gives an incomplete $0 subtotal on that day');
  const ax = H.pfHeroAxis(D('2026-07-01'), D('2026-07-07'), true);
  const hs = plain(H.pfHeroSeries(h, ax, null));
  assert.ok(!hs.value.some((p) => p.ts === d5.ts), 'no value point for the day without any price');
  assert.ok(hs.value.every((p) => p.y > 0), 'never a point at $0');
  const d4 = hs.value.find((p) => p.ts === D('2026-07-04') + 12 * 3600000);
  assert.deepEqual([d4.y, d4.partial], [0.02 * 86000, true], 'a positive partial subtotal is kept as a hollow point');
  assert.ok(!hs.invested.some((p) => p.ts === d5.ts), 'no invested point on a day without a value point');
  assert.equal(hs.partialDays, 1);
  // a complete $0 (nothing held, e.g. everything sold) is a real value and stays
  const z = plain(H.pfHeroSeries([{ ts: D('2026-07-02'), totalUsd: 0, complete: true, source: 'daily' }], ax, null));
  assert.equal(z.value.length, 1);
});

test('hero axis: history in the first 76%, the next 7 days in the rest; inverse maps back to the date', () => {
  const now = D('2026-07-31'), ax = H.pfHeroAxis(D('2026-07-01'), now, true);
  assert.equal(ax.u(D('2026-07-01')), 0); assert.equal(ax.u(now), 0.76); assert.ok(Math.abs(ax.u(now + 7 * 86400000) - 1) < 1e-12);
  for (const t of [D('2026-07-10'), now + 3 * 86400000]) assert.ok(Math.abs(ax.t(ax.u(t)) - t) < 1);
  const flat = H.pfHeroAxis(D('2026-07-01'), now, false); assert.equal(flat.u(now), 1); assert.equal(flat.end, now);
});

test('hero cones: the projection models\' own P10 / median / P90 at +1 and +7 days, starting at today\'s projected value', () => {
  const L = (a, b, c) => ({ p10: a, p50: b, p90: c });
  const sim = (k) => ({ sim: { nowValue: 1000, lines: { neutral: L(900 * k, 1000, 1100 * k), v1: L(890, 995, 1090), v2: L(880, 990, 1080), v2r: L(900, 1000, 1100) } } });
  const now = D('2026-07-31'), ser = H.pjChartSeries([], now, { 1: sim(1), 7: sim(0.9) }), ax = H.pfHeroAxis(D('2026-07-01'), now, true);
  const c = plain(H.pfHeroCones(ser, ax, ['neutral', 'v2']));
  assert.deepEqual(Object.keys(c), ['neutral', 'v2']);
  assert.deepEqual(c.neutral.upper.map((p) => p.y), [1000, 1100, 990]);
  assert.deepEqual(c.neutral.lower.map((p) => p.y), [1000, 900, 810]);
  assert.deepEqual(c.v2.median.map((p) => p.y), [1000, 990, 990]);
  assert.deepEqual(c.v2.p7, { p10: 880, p50: 990, p90: 1080 });
  assert.deepEqual(plain(H.pfHeroCones(null, ax, ['neutral'])), {});
});
