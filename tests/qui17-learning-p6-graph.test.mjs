// QUI-17 PR 3 · P6 (ChatGPT 2db3f5d4): QUI-11 graph improved for display only. Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const helpers = SRC.slice(SRC.indexOf('// ---- BEGIN view-model helpers'), SRC.indexOf('// ---- END view-model helpers ----'));
const chartSrc = SRC.slice(SRC.indexOf('function q11PriceTicks('), SRC.indexOf('// Chart width in CSS pixels'));
const ctx = vm.createContext({});
vm.runInContext(helpers + '\n' + chartSrc + '\nthis.api = { q11Model, q11ChartSvg, q11PriceTicks };', ctx);
const M = ctx.api;

const T0 = Date.UTC(2026, 11, 1), H = 3600e3;
const res = { ok: true, data: { ok: true, state: 'running', gate: { status: 'valid', go_comment_id: '737410c9-x', checkpoint_comment_id: 'e20e0b24-x' },
  day: 5, days: 30, t0: T0, generated_ts: T0 + 100 * H, thresholds: { follow_up: 55, follow_down: 45 },
  current: { origin: T0 + 96 * H, window_end: T0 + 108 * H, input: { decision_ts: T0 + 95 * H, score: 41.2 }, positions: { S1: 'SHORT', S2: 'LONG', S3: 'LONG', S5: 'FLAT' } },
  counts: { scheduled_total: 60, scheduled_elapsed: 9 },
  score_series: [{ decision_ts: T0 + H, score: 50 }, { decision_ts: T0 + 13 * H, score: 58 }, { decision_ts: T0 + 95 * H, score: 41.2 }] } };
const prices = Array.from({ length: 120 }, (_, i) => ({ ts: T0 - 24 * H + i * H, p: 44000 + 30 * i }));

test('graph draws the 45/55 zones, 12 h stripes, the current-window box, T0 and a right $k axis', () => {
  const svg = M.q11ChartSvg(M.q11Model(res, T0 + 100 * H), prices, 360);
  assert.match(svg, /rgba\(52,211,153,\.10\)/, 'zone above 55');
  assert.match(svg, /rgba\(251,113,133,\.11\)/, 'zone below 45');
  assert.ok((svg.match(/rgba\(255,255,255,\.035\)/g) || []).length >= 3, 'alternate 12 h stripes');
  assert.match(svg, /stroke-dasharray="3 3"\/><text[^>]*>current window<\/text>/);
  assert.match(svg, />T0<\/text>/);
  assert.match(svg, />\$4[4-8](\.\d)?k<\/text>/, 'right-hand $k labels');
  assert.match(svg, /aria-label="Top: BTC 1 hour price/);
});

test('missing prices or scores are shown as unavailable, never drawn as zero', () => {
  const m = M.q11Model({ ...res, data: { ...res.data, score_series: [] } }, T0 + 100 * H);
  const svg = M.q11ChartSvg(m, [], 360);
  assert.match(svg, /BTC price not available/);
  assert.match(svg, /No score reading in this period/);
  assert.ok(!/\$0k/.test(svg));
});

test('blocked start gate: no current window box and no score line', () => {
  const m = M.q11Model({ ...res, data: { ...res.data, gate: { status: 'missing' } } }, T0 + 100 * H);
  const svg = M.q11ChartSvg(m, prices, 360);
  assert.ok(!svg.includes('>current window</text>') && !svg.includes('stroke-opacity=".75" stroke-dasharray="3 3"'));
  assert.match(svg, /No score reading in this period/);
});

test('price ticks: 2 to 6 round values inside the range', () => {
  const t = M.q11PriceTicks(43800, 47900);
  assert.ok(t.length >= 2 && t.length <= 6); assert.ok(t.every((v) => v >= 43800 && v <= 47900 && v % 250 === 0));
});

test('P6 is display only: loader, model, gate and boundaries are byte-identical to main', () => {
  let main;
  try { main = execSync('git show origin/main:index.html', { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch { return; } // no git history in this checkout: the other tests still apply
  const cut = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
  for (const [a, b] of [['function q11Model(', 'function q11Boundaries('], ['function q11Boundaries(', '// ---- QUI-17 Aurora · Decision screen'],
    ['function loadQui11(', 'function q11GaugeSvg('], ['function q11GaugeSvg(', '\n}\n']])
    assert.equal(cut(SRC, a, b), cut(main, a, b), a);
});

test('Learning QUI-11 layout: compact tile first, existing tiles and start record under Details, no outcome shown', () => {
  const r = SRC.slice(SRC.indexOf('function renderQui11('), SRC.indexOf('// ---- QUI-17 Aurora · Decision screen (render'));
  assert.ok(r.indexOf('q11ChartSvg(') < r.indexOf('<details class="al-details" id="q11Details">'));
  assert.ok(r.indexOf('m.tiles.map(tile)') > r.indexOf('id="q11Details"'));
  assert.ok(r.indexOf('START RECORDED') > r.indexOf('id="q11Details"'));
  assert.ok(r.indexOf('gateWarn') < r.indexOf('id="q11Details"'), 'an invalid start record stays visible');
  assert.match(r, /shown only after the reading at day 30 to 32/);
  for (const bad of ['hit rate', 'pnl', 'p&l:', 'outcome']) assert.ok(!r.toLowerCase().includes(bad), bad);
});

test('the GLM progress count documents why round(rate × n) is exact', () => {
  assert.match(SRC, /round\(rate × n\) is the exact k for n < 10000 only/);
});
