// Unit tests for QUI-18 PR 5b (Portfolio › Capital and Planning, Aurora). Synthetic data only.
// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = SRC.indexOf('// ---- BEGIN view-model helpers'), b = SRC.indexOf('// ---- END view-model helpers ----');
const ctx = vm.createContext({});
vm.runInContext(SRC.slice(a, b) + '\nthis.api = { pfLedgerView, pfActiveBuys, PF_TYPES, pfPlanResult, pfDryPowder, pfBeMove, pfBeMoveText, pfScenarioBars, pfScenario, PF_SCENARIO_PCTS, pfShortUsd };', ctx);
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

// ---- Planning ----
const P = (o) => ({ asset: 'BTC', qty: 0.02, avgCostUsd: 97216.21, costUsd: 0.02 * 97216.21, price: 60034.5, valueUsd: 0.02 * 60034.5, unrealizedUsd: 0, ...o });

test('plan a purchase: figures are pfDryPowder\'s; break-even move after = (r.newAvg / price − 1) × 100 with the "Move needed" text', () => {
  const p = P(), R = H.pfPlanResult(p, 840.77), r = H.pfDryPowder(p, 840.77, p.price);
  assert.equal(R.state, 'ok');
  assert.deepEqual(JSON.parse(JSON.stringify(R.r)), JSON.parse(JSON.stringify(r)));
  assert.equal(R.beAfter, (r.newAvg / p.price - 1) * 100);
  assert.equal(H.pfBeMoveText(R.beAfter), ((r.newAvg / p.price - 1) * 100 >= 0 ? '+' : '') + ((r.newAvg / p.price - 1) * 100).toFixed(1) + '%');
  assert.equal(R.beBefore, H.pfBeMove(p.avgCostUsd, p.price));
  assert.ok(R.bar.newAvg < R.bar.avg && R.bar.now < R.bar.newAvg && R.bar.avg < 100, 'bar: now < new average < old average');
});

test('plan a purchase: no price, unknown average and no amount are explicit states, never a zero figure', () => {
  assert.equal(H.pfPlanResult(P({ price: null }), 100).state, 'noprice');
  assert.equal(H.pfPlanResult(P({ avgCostUsd: null }), 100).state, 'unknown');
  const z = H.pfPlanResult(P(), 0); assert.equal(z.state, 'noamount'); assert.equal(z.bar.newAvg, null);
  assert.equal(H.pfPlanResult(null, 100).state, 'none');
  assert.equal(H.pfBeMoveText(H.pfBeMove(null, 10)), '—');
});

test('scenarios: exactly −50, −25, 0, +25, +50, +100 from pfScenario; null P&L stays null', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(H.PF_SCENARIO_PCTS)), [-50, -25, 0, 25, 50, 100]);
  const pos = [P()], T = { costUsd: { value: pos[0].costUsd, complete: true }, valueUsd: { value: pos[0].valueUsd, complete: true } };
  const S = H.pfScenarioBars(pos, T);
  assert.deepEqual(JSON.parse(JSON.stringify(S.rows.map((r) => r.pct))), [-50, -25, 0, 25, 50, 100]);
  for (const r of S.rows) { const e = H.pfScenario(pos, r.pct); assert.equal(r.valueUsd, e.valueUsd); assert.equal(r.pnlUsd, e.pnlUsd); }
  assert.ok(Math.abs(S.breakEven.pct - (97216.21 / 60034.5 - 1) * 100) < 1e-9, 'portfolio break-even = cost / value − 1');
  assert.ok(S.rows.every((r) => r.h > 0 && r.h <= 100) && S.costPos > 0 && S.costPos <= 100);
  const unknownCost = H.pfScenarioBars([P({ costUsd: null, avgCostUsd: null })], { costUsd: { value: 0, complete: false }, valueUsd: T.valueUsd });
  assert.ok(unknownCost.rows.every((r) => r.pnlUsd === null), 'cost unknown: P&L is null (shown "—"), not zero');
  assert.equal(unknownCost.breakEven, null); assert.equal(unknownCost.cost, null);
  const partialValue = H.pfScenarioBars(pos, { costUsd: T.costUsd, valueUsd: { value: 100, complete: false } });
  assert.equal(partialValue.breakEven, null, 'value incomplete: no portfolio break-even figure');
  const above = H.pfScenarioBars([P({ price: 120000, valueUsd: 2400 })], { costUsd: T.costUsd, valueUsd: { value: 2400, complete: true } });
  assert.deepEqual(JSON.parse(JSON.stringify(above.breakEven)), { above: true, pct: null });
});

test('short amounts for phones', () => {
  assert.equal(H.pfShortUsd(1308.08), '$1.3k'); assert.equal(H.pfShortUsd(-2851.15, true), '−$2.9k');
  assert.equal(H.pfShortUsd(1073.07, true), '+$1.1k'); assert.equal(H.pfShortUsd(235), '$235'); assert.equal(H.pfShortUsd(null), '—');
});
