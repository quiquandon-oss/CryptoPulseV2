// Unit tests for QUI-18 PR 5b (Portfolio › Capital and Planning, Aurora). Synthetic data only.
// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = SRC.indexOf('// ---- BEGIN view-model helpers'), b = SRC.indexOf('// ---- END view-model helpers ----');
const ctx = vm.createContext({});
vm.runInContext(SRC.slice(a, b) + '\nthis.api = { pfLedgerView, pfActiveBuys, PF_TYPES };', ctx);
const H = ctx.api;
const D = (d) => Date.parse(d + 'T00:00:00Z');
const ids = (rows) => JSON.parse(JSON.stringify(rows.map((t) => t.id)));

// One row of every ledger type, plus a reversed buy and its reversal.
const TXS = [
  { id: 'd1', type: 'deposit', asset: 'USD', qty: 5000, ts: D('2026-01-01') },
  { id: 'b1', type: 'buy', asset: 'btc', qty: 0.1, price: 50000, price_ccy: 'USD', ts: D('2026-01-02') },
  { id: 'b2', type: 'buy', asset: 'BTC', qty: 0.1, price: 40000, price_ccy: 'USD', ts: D('2026-01-03') },
  { id: 'b3', type: 'buy', asset: 'ETH', qty: 1, price: 999, price_ccy: 'USD', ts: D('2026-01-04') },
  { id: 'r1', type: 'reversal', reverses_id: 'b3', ts: D('2026-01-05') },
  { id: 's1', type: 'sell', asset: 'BTC', qty: 0.05, price: 60000, price_ccy: 'USD', ts: D('2026-01-06') },
  { id: 'to', type: 'transfer_out', asset: 'BTC', qty: 0.02, transfer_id: 'x', ts: D('2026-01-07'), created_at: 1 },
  { id: 'ti', type: 'transfer_in', asset: 'BTC', qty: 0.02, transfer_id: 'x', ts: D('2026-01-07'), created_at: 2 },
  { id: 'rw', type: 'reward', asset: 'ETH', qty: 0.01, ts: D('2026-01-08') },
  { id: 'fe', type: 'fee', asset: 'BTC', qty: 0.0001, ts: D('2026-01-09') },
  { id: 'w1', type: 'withdrawal', asset: 'EUR', qty: 100, ts: D('2026-01-10') },
  { id: 'r2', type: 'reversal', reverses_id: 'w1', ts: D('2026-01-11') },
];

test('Capital "All": every row of every type, cash and reversals included, newest first (ledger order)', () => {
  const V = H.pfLedgerView(TXS);
  assert.equal(V.all.length, TXS.length, 'nothing dropped');
  assert.deepEqual([...new Set(V.all.map((t) => t.type))].sort(), [...H.PF_TYPES].sort(), 'every PF_TYPES type appears');
  assert.deepEqual(ids(V.all), ['r2', 'w1', 'fe', 'rw', 'ti', 'to', 's1', 'r1', 'b3', 'b2', 'b1', 'd1'], 'newest first; equal times: later created first');
  assert.deepEqual(JSON.parse(JSON.stringify([...V.reversed].sort())), ['b3', 'w1']);
  assert.equal(TXS[0].id, 'd1', 'the input is not reordered');
});

test('Capital "By coin": rows grouped by asset (case-insensitive); a reversal joins its row\'s group; deposits and withdrawals are cash', () => {
  const V = H.pfLedgerView(TXS);
  assert.deepEqual(JSON.parse(JSON.stringify(Object.keys(V.groups).sort())), ['BTC', 'CASH', 'ETH']);
  assert.deepEqual(ids(V.groups.BTC), ['fe', 'ti', 'to', 's1', 'b2', 'b1']);
  assert.deepEqual(ids(V.groups.ETH), ['rw', 'r1', 'b3'], 'the reversal of the ETH buy stays with ETH');
  assert.deepEqual(ids(V.groups.CASH), ['r2', 'w1', 'd1'], 'the reversal of a withdrawal stays with cash');
  assert.equal(Object.values(V.groups).reduce((n, g) => n + g.length, 0), TXS.length, 'each row in exactly one group');
  // a reversal of an unknown row is kept, not dropped
  const odd = H.pfLedgerView([{ id: 'r9', type: 'reversal', reverses_id: 'gone', ts: 1 }]);
  assert.deepEqual(JSON.parse(JSON.stringify(Object.keys(odd.groups))), ['OTHER']); assert.equal(odd.all.length, 1);
});

test('"N buys" counts active buys only: reversal rows and reversed buys do not count', () => {
  const V = H.pfLedgerView(TXS);
  assert.equal(H.pfActiveBuys(V.groups.BTC, V.reversed), 2);
  assert.equal(H.pfActiveBuys(V.groups.ETH, V.reversed), 0, 'the only ETH buy is reversed');
  assert.equal(H.pfActiveBuys(V.groups.CASH, V.reversed), 0);
  assert.equal(H.pfActiveBuys(V.groups.ETH, []), 1, 'without the reversal the buy counts');
});

test('empty or missing ledger: no rows, no groups', () => {
  for (const x of [[], null, undefined]) { const V = H.pfLedgerView(x); assert.equal(V.all.length, 0); assert.deepEqual(Object.keys(V.groups), []); }
});
