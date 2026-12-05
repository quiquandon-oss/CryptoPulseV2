// QUI-17 PR 3: Aurora Learning screen. Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const area = SRC.slice(SRC.indexOf("{ key: 'sentiment-v2'"), SRC.indexOf("{ key: 'comparison'"));
const tabs = [...area.matchAll(/\{ key: '([^']+)', label: '([^']+)', views: \[([^\]]+)\] \}/g)]
  .map((m) => ({ key: m[1], label: m[2], views: m[3] }));

test('Aurora exposes exactly Decision, Forecast, Learning and More', () => {
  assert.deepEqual(tabs.map((x) => x.label), ['Decision', 'Forecast', 'Learning', 'More']);
  assert.deepEqual(tabs.map((x) => x.key), ['decision', 'aurora-forecast', 'aurora-learning', 'aur-more']);
  assert.match(tabs[2].views, /aur-learning.*qui11/);
});

test('Learning contains the three agreed sections and keeps the existing QUI-11 view', () => {
  const start = SRC.indexOf('<!-- QUI-17 Aurora · Learning:');
  const end = SRC.indexOf('<!-- Sentiment V2 › V2 Forecast:', start);
  assert.ok(start >= 0 && end > start);
  const html = SRC.slice(start, end);
  for (const id of ['alProgress', 'alSentimentTrack', 'view-qui11', 'q11Body']) assert.ok(html.includes('id="' + id + '"'), id);
  assert.ok(!html.includes('view-decisions'), 'P5 Decisions history is not part of Learning');
  assert.match(html, /QUI-11/);
});

test('Learning reads existing read-only evaluation endpoints and reuses the established QUI-11 loader', () => {
  const loader = SRC.slice(SRC.indexOf('/* ---- QUI-17 Aurora · Learning screen'), SRC.indexOf('// Loads the data of whatever is on screen'));
  assert.match(loader, /getJson\(WORKER_URL\+'\/api\/glm\/evaluation'\)/);
  assert.match(loader, /getJson\(WORKER_URL\+'\/api\/sv2-forecast\?horizon=24'\)/);
  assert.doesNotMatch(loader, /method:\s*['"]POST['"]|fetch\([^)]*method:\s*['"]POST/);
  assert.match(SRC, /if \(on\('aur-learning'\)\) loadAuroraLearning\(force\);/);
  assert.match(SRC, /if \(on\('qui11'\)\) loadQui11\(force\);/);
});

test('60% progress scale and Wilson interval handle valid, empty and boundary samples', () => {
  const start = SRC.indexOf('/* ---- QUI-17 Aurora · Learning screen');
  const end = SRC.indexOf('// Loads the data of whatever is on screen', start);
  const ctx = vm.createContext({});
  vm.runInContext(SRC.slice(start, end) + '; this.api = { aurLearningWilson, aurLearningScale, aurLearningPct };', ctx);
  const M = ctx.api;
  assert.equal(M.aurLearningScale(0.30), 0);
  assert.equal(M.aurLearningScale(0.50), 40);
  assert.equal(M.aurLearningScale(0.60), 60);
  assert.equal(M.aurLearningScale(0.80), 100);
  assert.equal(M.aurLearningWilson(0, 0), null);
  const ci = M.aurLearningWilson(30, 50);
  assert.ok(ci[0] < 0.6 && ci[1] > 0.6 && ci[0] > 0 && ci[1] < 1);
  assert.equal(M.aurLearningPct(null), '—');
});

test('Learning never presents GLM or sentiment evaluation as a production control', () => {
  const start = SRC.indexOf('/* ---- QUI-17 Aurora · Learning screen');
  const end = SRC.indexOf('// Loads the data of whatever is on screen', start);
  const loader = SRC.slice(start, end);
  assert.match(loader, /read-only Worker endpoints/);
  assert.match(loader, /not, by itself, proof of improved predictive performance/);
  assert.match(loader, /not a head-to-head ranking/);
  assert.doesNotMatch(loader, /\/api\/glm\/run|\/api\/sentiment-v2\/run|\/api\/learning\//);
});

test('phone navigation in V2 follows the PR #88 bottom bar (owner decision 5 Dec 2026)', () => {
  assert.match(SRC, /body\.aur-v2-nav #areaTabs, body\.aur-v2-nav #areaTabsMore \{ display: none !important; \}/);
  const nav = SRC.slice(SRC.indexOf('function renderNav('), SRC.indexOf('function areaTabsHtml('));
  assert.match(nav, /const aurNav = r\.area === 'sentiment-v2'/);
  assert.match(nav, /AREAS\.filter\(\(a\) => a\.key !== area\.key\)/, 'every other area stays reachable from More');
  assert.match(nav, /data-route="\$\{area\.key\}\/aur-more"/, 'the V2 More page stays reachable');
});

test('V2 phone bar is the PR #88 floating pill with a gradient active tab', () => {
  const css = SRC.slice(SRC.indexOf('/* QUI-17 PR #88 mobile nav'), SRC.indexOf('/* QUI-17 PR #88 mobile nav') + 1400);
  assert.match(css, /body\.aur-v2-nav #areaNavMobile \{[^}]*border-radius: 999px/);
  assert.match(css, /width: min\(92vw, 420px\)/);
  assert.match(css, /#areaNavMobile > button\[aria-current="page"\] \{ background: linear-gradient\(135deg,#A78BFA 0%,#60A5FA 50%,#34D399 100%\)/);
  assert.match(css, /#areaNavMobile > button \{ min-height: 52px/);
});
