// Settings › System health and usage (OD-20): pure helpers. Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = SRC.indexOf('// ---- BEGIN view-model helpers'), b = SRC.indexOf('// ---- END view-model helpers ----');
const ctx = vm.createContext({});
vm.runInContext(SRC.slice(a, b) + '\nthis.api = { opsClassify, cronParse, cronNext, cronIntervalMs, ghWorkflowCrons, ghWorkflowFunction, ghUsageModel, opsSummary, opsFilter, opsBar, opsAgeText, opsDurText, OPS_STATUSES, OPS_STATUS_TONE, opsView, opsExplain, opsHeadline };', ctx);
const O = ctx.api;
const plain = (v) => JSON.parse(JSON.stringify(v));
const H = 3600000, D = 24 * H;
const NOW = Date.UTC(2026, 10, 22, 10, 30);   // Sunday

test('status contract and colours: LIVE green, DELAYED amber, DOWN red, DISABLED and UNKNOWN neutral', () => {
  assert.deepEqual(plain(O.OPS_STATUSES), ['LIVE', 'DELAYED', 'DOWN', 'DISABLED', 'UNKNOWN']);
  assert.deepEqual(plain(O.OPS_STATUS_TONE), { LIVE: 'good', DELAYED: 'warn', DOWN: 'bad', DISABLED: 'neutral', UNKNOWN: 'neutral' });
});

test('classification: every status from evidence, DISABLED never confused with DOWN', () => {
  const base = { now: NOW, expectedMs: D, graceMs: 2 * H };
  assert.equal(O.opsClassify({ ...base, enabled: false, lastSuccessTs: NOW }).status, 'DISABLED');
  assert.equal(O.opsClassify({ ...base }).status, 'UNKNOWN');
  assert.equal(O.opsClassify({ ...base, readable: false, lastSuccessTs: NOW }).status, 'UNKNOWN');
  assert.equal(O.opsClassify({ ...base, lastSuccessTs: NOW - 20 * H, lastAttemptTs: NOW - 20 * H, lastAttemptOk: true }).status, 'LIVE');
  assert.equal(O.opsClassify({ ...base, lastSuccessTs: NOW - 30 * H, lastAttemptTs: NOW - 30 * H, lastAttemptOk: true }).status, 'DELAYED');
  assert.equal(O.opsClassify({ ...base, lastSuccessTs: NOW - 4 * D, lastAttemptTs: NOW - 4 * D, lastAttemptOk: true }).status, 'DOWN');
  assert.equal(O.opsClassify({ ...base, lastSuccessTs: NOW - 30 * H, lastAttemptTs: NOW - H, lastAttemptOk: false }).status, 'DOWN');
  assert.equal(O.opsClassify({ ...base, lastSuccessTs: NOW - 5 * H, lastAttemptTs: NOW - H, lastAttemptOk: false }).status, 'DELAYED');
});

test('cron: next runs and the schedule interval, UTC (GitHub and Cloudflare semantics)', () => {
  assert.equal(O.cronNext('23 * * * *', NOW, 1)[0], Date.UTC(2026, 10, 22, 11, 23));
  assert.equal(O.cronNext('30 7 * * *', NOW, 1)[0], Date.UTC(2026, 10, 23, 7, 30));
  assert.equal(O.cronNext('0 9 * * 1', NOW, 1)[0], Date.UTC(2026, 10, 23, 9, 0));       // next Monday
  assert.deepEqual(plain(O.cronNext('0 */6 * * *', NOW, 2)), [Date.UTC(2026, 10, 22, 12), Date.UTC(2026, 10, 22, 18)]);
  assert.equal(O.cronIntervalMs(['0 * * * *'], NOW), H);
  assert.equal(O.cronIntervalMs(['25 */3 * * *'], NOW), 3 * H);
  assert.equal(O.cronIntervalMs(['40 21 * * *'], NOW), D);
  assert.equal(O.cronIntervalMs(['17 7 * * 1'], NOW), 7 * D);
  assert.equal(O.cronParse('bad cron'), null);
  assert.deepEqual(plain(O.cronNext('nonsense', NOW, 1)), []);
});

test('workflow YAML: every cron line is read (quotes, comments, several schedules)', () => {
  const y = "on:\n  schedule:\n    - cron: '30 7 * * *'   # daily\n    - cron: \"0 */6 * * *\"\n  workflow_dispatch:\n";
  assert.deepEqual(plain(O.ghWorkflowCrons(y)), ['30 7 * * *', '0 */6 * * *']);
  assert.deepEqual(plain(O.ghWorkflowCrons('on: push')), []);
});

test('workflow rows: disabled, failing, delayed, live and the on-push Pages deploy', () => {
  const wf = (state = 'active', path = '.github/workflows/exp008-chronos.yml') => ({ id: 1, state, path, name: 'EXP-008' });
  const run = (h, conclusion = 'success') => ({ status: 'completed', conclusion, run_started_at: new Date(NOW - h * H).toISOString(), created_at: new Date(NOW - h * H).toISOString(), html_url: 'u' });
  const repo = 'quiquandon-oss/PulseWorkerV2', crons = ['40 21 * * *'];
  const live = O.ghWorkflowFunction(repo, wf(), [run(13)], crons, NOW);
  assert.equal(live.status, 'LIVE'); assert.equal(live.category, 'core'); assert.equal(live.name, 'Chronos-2 run (GitHub Action)');
  assert.equal(live.expected_ms, D); assert.equal(live.next_ts, Date.UTC(2026, 10, 22, 21, 40));
  assert.equal(O.ghWorkflowFunction(repo, wf('disabled_manually'), [run(13, 'failure')], crons, NOW).status, 'DISABLED');
  assert.equal(O.ghWorkflowFunction(repo, wf(), [run(1, 'failure'), run(40)], crons, NOW).status, 'DOWN');
  assert.equal(O.ghWorkflowFunction(repo, wf(), [run(40)], crons, NOW).status, 'DELAYED');
  assert.equal(O.ghWorkflowFunction(repo, wf(), [], crons, NOW).status, 'UNKNOWN');
  const pages = (c) => O.ghWorkflowFunction('quiquandon-oss/CryptoPulseV2', { id: 2, state: 'active', path: '.github/workflows/deploy.yml', name: 'Deploy' }, [run(5, c)], [], NOW);
  assert.deepEqual([pages('success').status, pages('failure').status, pages('success').name], ['LIVE', 'DOWN', 'Frontend deployment (GitHub Pages)']);
});

test('GitHub usage: never invents minutes or an allowance; unavailable and partial are explicit', () => {
  const none = O.ghUsageModel([{ ok: false, reason: 'GitHub API rate limit reached' }, { ok: false }], NOW);
  assert.equal(none.available, false); assert.match(none.reason, /rate limit/);
  const r = { ok: true, total_count: 640, failed_count: 7, runs: [{ name: 'A', status: 'completed', conclusion: 'success', created_at: new Date(NOW - H).toISOString(), run_started_at: new Date(NOW - H).toISOString(), updated_at: new Date(NOW - H + 90e3).toISOString(), html_url: 'x' }] };
  const u = O.ghUsageModel([r, { ok: false, reason: 'down' }], NOW);
  assert.equal(u.available, true); assert.equal(u.partial, true);
  assert.equal(u.executions, 640); assert.equal(u.failed, 7);
  assert.equal(u.billable_minutes, null); assert.equal(u.allowance, null);
  assert.equal(u.wall_minutes_sampled, 2);   // 90 s, from timestamps, labelled as not billable
});

test('usage bars: 0 %, below warning, warning at 70 %, critical at 90 %, capped at 100 %, unknown when missing', () => {
  assert.deepEqual(plain(O.opsBar(0)), { pct: 0, tone: 'good', width: 0 });
  assert.equal(O.opsBar(69.9).tone, 'good');
  assert.equal(O.opsBar(70).tone, 'warn');
  assert.equal(O.opsBar(90).tone, 'bad');
  assert.deepEqual(plain(O.opsBar(121.3)), { pct: 121.3, tone: 'bad', width: 100 });
  assert.deepEqual(plain(O.opsBar(null)), { pct: null, tone: 'neutral', width: 0 });
});

test('summary and filters by category and status', () => {
  const f = [{ status: 'LIVE', category: 'core' }, { status: 'DOWN', category: 'core' }, { status: 'DISABLED', category: 'infra' }];
  assert.deepEqual(plain(O.opsSummary(f)), { total: 3, LIVE: 1, DELAYED: 0, DOWN: 1, DISABLED: 1, UNKNOWN: 0 });
  assert.equal(O.opsFilter(f, 'core', 'all').length, 2);
  assert.equal(O.opsFilter(f, 'all', 'DISABLED').length, 1);
  assert.equal(O.opsFilter(f, 'infra', 'LIVE').length, 0);
});

test('age and duration text', () => {
  assert.equal(O.opsAgeText(NOW - 30 * 60000, NOW), '30 min ago');
  assert.equal(O.opsAgeText(NOW - 3 * H, NOW), '3 h ago');
  assert.equal(O.opsAgeText(NOW + 2 * H, NOW), 'in 2 h');
  assert.equal(O.opsDurText(7 * D), '7 d');
  assert.equal(O.opsAgeText(null, NOW), '—');
});

test('page wiring: Settings loads the panel; the panel has no control that writes (GET only)', () => {
  assert.match(SRC, /if \(on\('settings'\)\) \{ renderSettings\(\); loadOpsPanel\(force\); \}/);
  const r = SRC.slice(SRC.indexOf('// ---- Settings › System health and usage'), SRC.indexOf('function renderSettings(){'));
  assert.doesNotMatch(r, /method:\s*'(POST|PUT|DELETE|PATCH)'/);
  assert.match(r, /\/api\/ops\/health/);
});

test('step 7 view: disabled rows and the GitHub summary row are not counted; groups by role', () => {
  const fns = [
    { id: 'a', name: 'A', category: 'core', status: 'LIVE' }, { id: 'b', name: 'B', category: 'core', status: 'DOWN' },
    { id: 'c', name: 'C', category: 'data', status: 'DELAYED' }, { id: 'd', name: 'D', category: 'infra', status: 'UNKNOWN' },
    { id: 'e', name: 'E', category: 'research', status: 'DISABLED' }, { id: 'gh_actions', name: 'GitHub', category: 'infra', status: 'LIVE' },
  ];
  const v = plain(O.opsView(fns));
  assert.equal(v.total, 4); assert.equal(v.live, 1);
  assert.deepEqual(v.attention.map((f) => f.id), ['b', 'c']);
  assert.deepEqual(v.unknown.map((f) => f.id), ['d']);
  assert.deepEqual(v.disabled.map((f) => f.id), ['e']);
  assert.deepEqual(v.groups.map((g) => [g.key, g.label, g.rows.length]), [['core', 'Forecast engines', 2], ['data', 'Data and evidence', 1], ['infra', 'Infrastructure', 1]]);
  assert.deepEqual([v.groups[0].live, v.groups[0].down], [1, 1]);
  assert.deepEqual(plain(O.opsView([])), { total: 0, live: 0, attention: [], unknown: [], disabled: [], groups: [] });
});

test('step 7 explanation: only a GitHub row that is late but whose latest run succeeded; Worker twin named', () => {
  const gh = { id: 'gh:quiquandon-oss/PulseWorkerV2:event-detection-schedule.yml', origin: 'github', status: 'DOWN', details: { latest_conclusion: 'success' } };
  const fns = [gh, { id: 'events', status: 'LIVE' }];
  assert.equal(O.opsExplain(gh, fns), 'Latest run succeeded. GitHub scheduled start is behind. The Worker performs the event detection itself (Live).');
  assert.equal(O.opsExplain({ ...gh, id: 'gh:x:live-evidence-collection.yml', status: 'DELAYED' }, fns), 'Latest run succeeded. GitHub scheduled start is behind.');
  assert.equal(O.opsExplain({ ...gh, details: { latest_conclusion: 'failure' } }, fns), null);
  assert.equal(O.opsExplain({ ...gh, status: 'LIVE' }, fns), null);
  assert.equal(O.opsExplain({ ...gh, origin: 'worker' }, fns), null);
});

test('step 7 headline: engine down first, attention names, unknown and read errors stated', () => {
  const v = O.opsView([{ id: 'a', name: 'GLM daily', category: 'core', status: 'DOWN' }, { id: 'b', name: 'X', category: 'data', status: 'UNKNOWN' }]);
  assert.deepEqual(plain(O.opsHeadline(v, 1)), { head: 'A forecast engine is down. 1 function needs attention.', text: 'Needs attention: GLM daily. 1 status is unknown. 1 source could not be read.' });
  const ok = O.opsView([{ id: 'a', name: 'A', category: 'core', status: 'LIVE' }, { id: 'b', name: 'B', category: 'data', status: 'LIVE' }]);
  // Worker unread: status unavailable; never "Nothing needs attention" and never "All N counted functions are live".
  assert.deepEqual(plain(O.opsHeadline(ok, 1, true)), { head: 'Worker health could not be read. Function status is unavailable.', text: '1 source could not be read.' });
  assert.deepEqual(plain(O.opsHeadline(ok, 0, true)), { head: 'Worker health could not be read. Function status is unavailable.', text: '' });
  assert.deepEqual(plain(O.opsHeadline(v, 2, true)), { head: 'Worker health could not be read. Function status is unavailable.', text: 'Needs attention: GLM daily. 1 status is unknown. 2 sources could not be read.' });
  assert.deepEqual(plain(O.opsHeadline(ok, 0)), { head: 'V2 decisions and forecasts are running. Nothing needs attention.', text: 'All 2 counted functions are live.' });
});

test('GLM daily evidence job: explained as evidence only; never makes the headline say a forecast engine is down', () => {
  const daily = { id: 'glm_daily', name: 'GLM daily evidence analysis (07:00 UTC)', category: 'core', status: 'DOWN', why: 'latest attempt failed (latest: invalid_output)' };
  const ex = O.opsExplain(daily, [daily]);
  assert.match(ex, /^Latest attempt failed \(latest: invalid_output\)\. Scheduled evidence analysis only\./);
  assert.match(ex, /not the health of the GLM regime adjustment/);
  assert.equal(O.opsExplain({ ...daily, status: 'LIVE' }, [daily]), null);
  const v = O.opsView([daily, { id: 'glm_adjust', name: 'V2 probability adjustment (GLM tick hook)', category: 'core', status: 'LIVE' }]);
  assert.equal(O.opsHeadline(v, 0).head, 'V2 decisions and forecasts are running. 1 function needs attention.');
  const v2 = O.opsView([daily, { id: 'knn', name: 'k-NN', category: 'core', status: 'DOWN' }]);
  assert.equal(O.opsHeadline(v2, 0).head, 'A forecast engine is down. 2 functions need attention.');
});
