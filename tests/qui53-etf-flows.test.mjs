// QUI-53 ETF Flows: response mapping, missing-value semantics, rendering states and the no-credential boundary.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

await import('../assets/etf-flows.js');
const E = globalThis.EtfFlows;
const fixture = JSON.parse(await readFile(new URL('../assets/etf-flows-fixture.json', import.meta.url), 'utf8'));
const js = await readFile(new URL('../assets/etf-flows.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const NOW = Date.parse(fixture.provider_updated_at) + 2 * 3600e3;
const clone = () => JSON.parse(JSON.stringify(fixture));
const vmOf = (j = fixture, nowTs = NOW) => { const m = E.mapResponse(j, { nowTs }); assert.ok(m.ok, m.error); return m.vm; };

test('fixture is labelled illustrative and uses invented funds only', () => {
  assert.match(fixture._fixture, /ILLUSTRATIVE TEST FIXTURE/);
  assert.ok(fixture.funds.funds.every((f) => /^Illustrative /.test(f.name) && /^Example Issuer/.test(f.issuer) && /^ILL/.test(f.ticker)));
});

test('maps every provider asset dynamically, ranks by published AUM, keeps missing assets listed', () => {
  const vm = vmOf();
  assert.deepEqual(vm.assets.map((a) => a.symbol), ['BTC', 'ETH', 'SOL', 'XRP', 'HYPE', 'LINK', 'LTC', 'DOGE']);
  const doge = vm.assets.find((a) => a.symbol === 'DOGE');
  assert.equal(doge.daily, null); assert.equal(doge.weekly, null); assert.equal(doge.aggregate, null); assert.equal(doge.listed_missing, true);
  assert.equal(vm.partial, true);
  assert.deepEqual(vm.coverage.missing_assets, ['DOGE']);
  assert.equal(vm.coverage.fund_count, 9);
});

test('HYP stays the provider symbol; HYPE is display only', () => {
  const h = vmOf().assets.find((a) => a.provider_symbol === 'HYP');
  assert.equal(h.symbol, 'HYPE');
  assert.equal(E.displaySymbol('HYP'), 'HYPE');
  assert.equal(E.displaySymbol('BTC'), 'BTC');
});

test('zero is a value, null is not published; nothing is imputed', () => {
  const vm = vmOf();
  const xrp = vm.assets.find((a) => a.symbol === 'XRP');
  assert.equal(xrp.daily.net_flow_usd_m, 0);
  assert.equal(E.valueState(0), 'zero');
  assert.equal(E.valueState(null), 'missing');
  assert.equal(E.valueState(undefined), 'missing');
  assert.equal(E.fmtUsdM(null), 'not published');
  assert.equal(E.fmtUsdM(0, { signed: true }), '$0.0M');
  const xrpAgg = xrp.aggregate;
  assert.equal(xrpAgg.coins_held, null);                               // not 0
  const fundC = vm.funds.find((f) => f.ticker === 'ILLBC');
  assert.equal(fundC.net_assets_usd_m, null);
  const out = E.renderFunds(vm.funds.filter((f) => f.provider_symbol === 'BTC'));
  assert.match(out, /data-etf-fund="ILLBC"[\s\S]*?not published/);
  assert.doesNotMatch(out.slice(out.indexOf('ILLBC')), /\$0\.0M/);
});

test('KPIs sum only published values and say how many assets contributed', () => {
  const k = vmOf().kpis;
  assert.equal(k.total_aum_usd_m, 100000 + 20000 + 800 + 500 + 60 + 40 + 10);
  assert.equal(k.aum_assets, 7);
  assert.equal(k.latest_daily_date, '2026-12-17');
  assert.equal(k.latest_daily_assets, 5);                              // LINK and LTC have older latest dates; DOGE none
  assert.equal(Math.round(k.latest_daily_usd_m * 10) / 10, 412.5 - 88 + 12.3 + 0 + 3.4);
  assert.equal(k.weekly_assets, 7);
});

test('stale provider response and stale per-asset observations are flagged', () => {
  const fresh = vmOf();
  assert.equal(fresh.stale, false);
  assert.deepEqual(fresh.stale_assets, ['LTC']);                       // latest observation 7 days old
  const stale = vmOf(fixture, Date.parse(fixture.provider_updated_at) + 100 * 3600e3);
  assert.equal(stale.stale, true);
  const j = clone(); j.summary.response_freshness = 'stale';
  assert.equal(vmOf(j).stale, true);
  assert.match(E.renderDashboard(stale, { fixture: false }), /data-etf="stale"/);
});

test('weekend zero on a calendar-zero asset is a placeholder, a weekday zero is a real zero', () => {
  const vm = vmOf();
  const cz = vm.calendar_zero_symbols;
  assert.equal(E.dayKind({ date: '2026-12-13', total_usd_m: 0 }, 'BTC', cz), 'placeholder');     // Sunday
  assert.equal(E.dayKind({ date: '2026-12-14', total_usd_m: 0 }, 'BTC', cz), 'zero');            // Monday
  assert.equal(E.dayKind({ date: '2026-12-13', total_usd_m: 0 }, 'LINK', cz), 'zero');           // not calendar-zero
  assert.equal(E.dayKind({ date: '2026-12-14', total_usd_m: null }, 'BTC', cz), 'missing');
  const svg = E.renderHistory(E.mapFundFlows(fixture.fund_flows), vm);
  assert.equal((svg.match(/data-kind="placeholder"/g) || []).length, 4);
  assert.match(svg, /4 weekend calendar placeholder day\(s\) shown flat, not as real zero flows/);
});

test('malformed, error and empty responses produce explicit states', () => {
  assert.equal(E.mapResponse(null).ok, false);
  assert.equal(E.mapResponse({ ok: true }).code, 'MALFORMED');
  const err = E.mapResponse({ ok: false, code: 'PROVIDER_TIMEOUT', error: 'Provider request timed out.' });
  assert.deepEqual([err.ok, err.code], [false, 'PROVIDER_TIMEOUT']);
  const empty = { ...clone(), coverage: { missing_assets: [] }, summary: { assets: [] }, weekly: { assets: [] }, funds: { assets: [], funds: [] } };
  const vm = vmOf(empty);
  assert.equal(vm.empty, true);
  assert.match(E.renderDashboard(vm, {}), /data-etf="empty"/);
  assert.match(E.renderState('error', 'x'), /role="alert"/);
  assert.match(E.renderState('owner-access-required'), /makes no request/);
});

test('rendered output escapes provider strings', () => {
  const j = clone(); j.funds.funds[0].name = '<img src=x onerror=alert(1)>';
  const html2 = E.renderFunds(vmOf(j).funds.filter((f) => f.provider_symbol === 'BTC'));
  assert.doesNotMatch(html2, /<img/);
  assert.match(html2, /&lt;img/);
});

test('only https filing links are rendered', () => {
  const j = clone(); j.funds.funds[3].staking.filing_url = 'javascript:alert(1)';
  assert.doesNotMatch(E.renderFunds(vmOf(j).funds.filter((f) => f.provider_symbol === 'ETH')), /javascript:/);
});

test('no credential path: no token, Authorization header or storage in the ETF code; the public app never uses the live source', () => {
  const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');   // comments may explain the boundary
  const loader = code(html.slice(html.indexOf('function loadEtfFlows'), html.indexOf('function goRoute')));
  for (const src of [code(js), loader]) assert.doesNotMatch(src, /Authorization|Bearer|localStorage|sessionStorage|prompt\(|OPS_ADMIN|STAGE7/);
  // The public app's loader can only pick the unavailable or fixture source: no live source, research URL or credentials.
  assert.doesNotMatch(loader, /liveSource|api\/research|credentials/);
  assert.doesNotMatch(html, /liveSource|api\/research\/cryptoetf/);
  // In the module, the research path and credentials appear only inside liveSource (used by the Worker-origin owner page).
  const live = code(js).slice(code(js).indexOf('function liveSource'), code(js).indexOf('return { kind: \'live\''));
  assert.equal((code(js).match(/api\/research\/cryptoetf/g) || []).length, (live.match(/api\/research\/cryptoetf/g) || []).length);
  assert.equal((code(js).match(/credentials:/g) || []).length, 1);
  assert.match(live, /credentials: 'same-origin'/);
  assert.equal(E.unavailableSource.kind, 'unavailable');
  assert.equal(typeof E.unavailableSource.overview, 'undefined');      // the public app cannot issue a request
});

test('liveSource sends a same-origin request with the custom header and no Authorization; 401 asks to sign in', async () => {
  const calls = [];
  const fake = (status, body) => async (url, opts) => { calls.push({ url, opts }); return { ok: status === 200, status, json: async () => body }; };
  const src = E.liveSource(fake(200, clone()));
  const j = await src.overview(); assert.ok(j.coverage);
  await src.asset('HYP');
  assert.equal(calls[0].url, '/api/research/cryptoetf'); assert.equal(calls[1].url, '/api/research/cryptoetf?asset=HYP');
  for (const c of calls) {
    assert.equal(c.opts.credentials, 'same-origin'); assert.equal(c.opts.headers['X-CryptoPulse-Research'], '1');
    assert.ok(!Object.keys(c.opts.headers).some((k) => /authorization/i.test(k)));
  }
  const el = { innerHTML: '' };
  await E.load(el, { source: E.liveSource(fake(401, { ok: false })), force: true });
  assert.match(el.innerHTML, /data-etf="state-signin-required"/); assert.match(el.innerHTML, /href="\/research-lab\/signin"/);
  await E.load(el, { source: E.liveSource(fake(502, { ok: false, error: 'Provider request failed.' })), force: true });
  assert.match(el.innerHTML, /role="alert"/); assert.match(el.innerHTML, /Provider request failed\./);
});

test('public state links to the Worker owner view and makes no request', async () => {
  const el = { innerHTML: '' };
  await E.load(el, { source: E.unavailableSource, force: true });
  assert.match(el.innerHTML, /data-etf="owner-view-link" href="https:\/\/pulseworker-v2\.quiquandon\.workers\.dev\/research-lab\/etf-flows"/);
});

test('ETF Flows is a separate area; Forecast and every other route are unchanged', () => {
  assert.match(html, /\{ key: 'etf-flows', label: 'ETF Flows', short: 'ETF', icon: 'account_balance', views: \['etf'\] \}/);
  assert.match(html, /\{ key: 'aurora-forecast', label: 'Forecast', views: \['aur-forecast'\] \}/);
  assert.match(html, /if \(on\('etf'\)\) loadEtfFlows\(force\);/);
  assert.match(html, /id="view-etf"/);
  assert.match(html, /<script src="assets\/etf-flows\.js"><\/script>/);
  assert.match(html, /<link rel="stylesheet" href="assets\/etf-flows\.css">/);
});
