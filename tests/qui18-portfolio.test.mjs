// Unit tests for QUI-18 PR 5a (Portfolio › Holdings, Aurora). Synthetic data only.
// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = SRC.indexOf('// ---- BEGIN view-model helpers'), b = SRC.indexOf('// ---- END view-model helpers ----');
const ctx = vm.createContext({});
vm.runInContext(SRC.slice(a, b) + '\nthis.api = { pfDailyHistory, pfCompute };', ctx);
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
