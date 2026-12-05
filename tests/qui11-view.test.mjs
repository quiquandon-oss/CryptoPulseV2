// QUI-14 PR 4: V2 Challenger (QUI-11) view model. Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = SRC.indexOf('// ---- BEGIN view-model helpers'), b = SRC.indexOf('// ---- END view-model helpers ----');
const ctx = vm.createContext({});
vm.runInContext(SRC.slice(a, b) + '\nthis.api = { q11Model, q11Boundaries, Q11_RULES };', ctx);
const M = ctx.api;
const plain = (x) => JSON.parse(JSON.stringify(x));

const T0 = Date.UTC(2026, 11, 1), H = 3600e3;
const VALID_GATE = { status: 'valid', reason: null, go_comment_id: '737410c9-f2dd-4d9c-a4df-228f9036bd32', checkpoint_comment_id: 'e20e0b24-07aa-4ec5-8565-7654abda30a0' };
const status = (over = {}) => ({ ok: true, data: {
  ok: true, state: 'running', gate: VALID_GATE, day: 4, days: 30, t0: T0, generated_ts: T0 + 3 * 24 * H + 5 * H,
  banner: 'Pre-registered challenger test — research only, not trading advice. It does not change the current V2 forecast.',
  integration: 'Not integrated — monitored only', protocol: 'QUI-11 v1.5 (frozen 2026-11-30)',
  preregistration_sha256: '42932e940f5b0064a2225e677f70f9fa51f07993aca7f71dfb6a7913b88cc699', pinned_commit: '86fdf6a02c1a70b3f61a4c20bd63522cbabdcc4b',
  version_check: { expected: 'sv2-1.1.0', latest: 'sv2-1.1.0', ok: true }, thresholds: { follow_up: 55, follow_down: 45 },
  current: { origin: T0 + 72 * H, window_end: T0 + 84 * H, input: { decision_ts: T0 + 71 * H, status: 'OK', score: 41.2 },
    positions: { S1: 'SHORT', S2: 'LONG', S3: 'LONG', S5: 'FLAT' } },
  counts: { scheduled_total: 60, scheduled_elapsed: 7, pending: 1, compromised: 1, M: 5, abstentions: { S1: 0, S2: 0, S3: 0, S5: 2 } },
  score_series: [{ decision_ts: T0 - H, score: 40 }, { decision_ts: T0 + H, score: null }], ...over } });


test('running: badge, static integration text, banner, four rules with neutral labels', () => {
  const m = M.q11Model(status(), T0);
  assert.equal(m.badge, 'Pre-registered test — running');
  assert.equal(m.integration, 'Not integrated — monitored only');
  assert.match(m.banner, /research only, not trading advice/);
  assert.deepEqual(plain(m.positions.map((p) => p.key)), ['S1', 'S2', 'S3', 'S5']);
  assert.deepEqual(plain(m.positions.map((p) => p.label)), ['SHORT', 'LONG', 'LONG', 'FLAT']);
});

test('gauge on the 0-100 score with the 45 and 55 marks', () => {
  const g = M.q11Model(status(), T0).gauge;
  assert.equal(g.score, 41.2); assert.equal(g.low, 45); assert.equal(g.high, 55); assert.equal(g.zone, 'below 45');
});

test('four counts, progress and integrity', () => {
  const m = M.q11Model(status(), T0);
  assert.deepEqual(plain(m.counts.map((c) => c.label)), ['Scheduled', 'Compromised', 'Usable (M)', 'Abstentions']);
  assert.equal(m.counts[0].value, '7 / 60');
  assert.equal(m.counts[3].value, 'S1 0 · S2 0 · S3 0 · S5 2');
  assert.equal(m.progress.pct, 12); assert.equal(m.progress.day, 4);
  assert.equal(m.integrity.sha, '42932e940f5b'); assert.equal(m.integrity.versionOk, true);
  assert.equal(m.scores.length, 1);                        // null scores dropped
});

test('no outcome value reaches the view model', () => {
  const text = JSON.stringify(M.q11Model(status(), T0));
  for (const bad of ['pnl', 'P&L', 'hit', 'return', 'realized', 'p_up', 'btc_price']) assert.ok(!text.includes(bad), bad);
});

test('not started, ended (A12) and unavailable states', () => {
  assert.equal(M.q11Model(status({ state: 'not_started', current: null }), T0).badge, 'Pre-registered test — not started');
  assert.deepEqual(plain(M.q11Model(status({ state: 'not_started', current: null }), T0).positions.map((p) => p.label)), ['—', '—', '—', '—']);
  assert.equal(M.q11Model(status({ state: 'ended_a12', current: null }), T0).badge, 'Pre-registered test — ended (calculation changed)');
  assert.equal(M.q11Model({ ok: false, error: 'HTTP 404' }, T0).state, 'unavailable');
});

test('12 h boundaries from T0', () => {
  assert.deepEqual(plain(M.q11Boundaries(T0, T0 - H, T0 + 25 * H)), [T0, T0 + 12 * H, T0 + 24 * H]);
});

test('the tab sits under Sentiment V2 only (no new top-level area)', () => {
  const area = SRC.slice(SRC.indexOf("{ key: 'sentiment-v2'"), SRC.indexOf("{ key: 'comparison'"));
  assert.ok(area.includes("{ key: 'aurora-learning', label: 'Learning', views: ['aur-learning', 'qui11'] }"));
  assert.equal((SRC.match(/key: 'challenger'/g) || []).length, 0, 'QUI-11 is part of Learning, not a fifth screen');
  assert.ok(SRC.indexOf('<div id="view-aur-learning" class="hidden">') < SRC.indexOf('<div id="view-qui11" class="hidden">'), 'the existing QUI-11 panel is nested inside Learning');
  assert.ok(SRC.includes("if (on('qui11')) loadQui11(force);"));
});

test('§12 start gate: recorded, awaiting and invalid states', () => {
  const ok = M.q11Model(status({ gate: { status: 'valid', reason: null, go_comment_id: '737410c9-f2dd-4d9c-a4df-228f9036bd32',
    checkpoint_comment_id: 'e20e0b24-07aa-4ec5-8565-7654abda30a0' } }), T0);
  assert.equal(ok.gate.ok, true); assert.match(ok.gate.text, /owner GO 737410c9 · §12 PASS e20e0b24/);
  const wait = M.q11Model(status({ state: 'awaiting_gate', current: null, gate: { status: 'missing', reason: 'no §12/GO gate record' } }), T0);
  assert.equal(wait.badge, 'Pre-registered test — awaiting start record'); assert.equal(wait.gate.ok, false);
  assert.deepEqual(plain(wait.positions.map((p) => p.label)), ['—', '—', '—', '—']);
  const bad = M.q11Model(status({ state: 'gate_invalid', current: null, gate: { status: 'invalid', reason: 'a §12 condition is not PASS' } }), T0);
  assert.equal(bad.badge, 'Pre-registered test — start record invalid'); assert.match(bad.gate.text, /invalid: a §12 condition is not PASS/);
});

const VALID = { status: 'valid', reason: null, go_comment_id: '737410c9-f2dd-4d9c-a4df-228f9036bd32', checkpoint_comment_id: 'e20e0b24-07aa-4ec5-8565-7654abda30a0' };
const hidden = (m) => { assert.equal(m.window, null); assert.equal(m.gauge.score, null); assert.equal(m.scores.length, 0);
  assert.deepEqual(plain(m.positions.map((p) => p.label)), ['—', '—', '—', '—']); };

test('fail closed: state=running + no gate field (older backend) + populated current shows no position', () => {
  const m = M.q11Model(status({ gate: undefined }), T0);               // state running, populated current, no gate field
  assert.equal(m.state, 'awaiting_gate'); assert.equal(m.badge, 'Pre-registered test — awaiting start record');
  assert.equal(m.gate.ok, false); assert.match(m.gate.text, /not reported by the backend/); hidden(m);
});

test('fail closed: state=running + invalid gate + populated current shows no position', () => {
  const m = M.q11Model(status({ gate: { status: 'invalid', reason: 'a §12 condition is not PASS' } }), T0);
  assert.equal(m.state, 'gate_invalid'); hidden(m);
});

test('fail closed: state=running + unknown gate status + populated current shows no position', () => {
  const m = M.q11Model(status({ gate: { status: 'weird' } }), T0);
  assert.equal(m.state, 'awaiting_gate'); hidden(m);
});

test('valid gate: running with positions; before T0: not_started with no gate line', () => {
  const m = M.q11Model(status({ gate: VALID }), T0);
  assert.equal(m.state, 'running'); assert.deepEqual(plain(m.positions.map((p) => p.label)), ['SHORT', 'LONG', 'LONG', 'FLAT']);
  const pre = M.q11Model(status({ state: 'not_started', current: null, generated_ts: T0 - H, gate: undefined }), T0 - H);
  assert.equal(pre.state, 'not_started'); assert.equal(pre.gate, null);
});

test('fail closed: not_started + missing gate + populated current at/after T0 (viewer clock) shows no position', () => {
  const m = M.q11Model(status({ state: 'not_started', gate: undefined }), T0 + H);
  assert.equal(m.state, 'awaiting_gate'); hidden(m);
});

test('fail closed: stale pre-T0 generated_ts, viewer clock after T0, populated current, no gate', () => {
  const m = M.q11Model(status({ state: 'not_started', generated_ts: T0 - H, gate: undefined }), T0 + 5 * H);
  assert.equal(m.state, 'awaiting_gate'); hidden(m);
  const inv = M.q11Model(status({ state: 'not_started', generated_ts: T0 - H, gate: { status: 'invalid', reason: 'x' } }), T0 + 5 * H);
  assert.equal(inv.state, 'gate_invalid'); hidden(inv);
});

test('fail closed: viewer clock before T0 but backend says running and no gate', () => {
  const m = M.q11Model(status({ gate: undefined }), T0 - H);
  assert.equal(m.state, 'awaiting_gate'); hidden(m);
});

test('fail closed: no Sentiment V2 score point reaches the chart for a missing, unknown or invalid gate', () => {
  const series = [{ decision_ts: T0 + H, score: 41 }, { decision_ts: T0 + 2 * H, score: 42 }];
  for (const gate of [undefined, { status: 'weird' }, { status: 'invalid', reason: 'x' }]) {
    const m = M.q11Model(status({ gate, score_series: series }), T0 + 3 * H);
    assert.equal(m.scores.length, 0); hidden(m);
  }
  assert.equal(M.q11Model(status({ score_series: series }), T0 + 3 * H).scores.length, 2);   // valid gate: shown
});
