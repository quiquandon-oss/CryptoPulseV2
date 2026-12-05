// Browser test of Portfolio › Projection (OD-15) with synthetic data only. Every external call is answered from
// generated fixtures (Hyperliquid prices and candles, PulseWorkerV2 comparison + forecast-research); V1 gets 404.
// Run: node tests/e2e/projection-smoke.cjs <page-url>
const { chromium, devices } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:8765/index.html';
const res = []; const ok = (c, m) => res.push((c ? 'PASS ' : 'FAIL ') + m);
const DAY = 86400000, NOW = Date.now(), seed = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
function candles(coin){ const r = seed(coin.length * 977 + coin.charCodeAt(0)), out = []; let p = { BTC: 70000, ETH: 3000, SOL: 150 }[coin] || 10;
  for(let i = 400; i >= 0; i--){ const t = Math.floor((NOW - i * DAY) / DAY) * DAY; p *= Math.exp(0.03 * (r() - 0.5)); out.push({ t, T: t + DAY - 1, s: coin, i: '1d', o: String(p), c: String(p), h: String(p), l: String(p), v: '1', n: 1 }); }
  return out; }
function comparison(){ const r = seed(5), pts = []; for(let i = 120; i >= 0; i--){ const ts = NOW - i * DAY + 3600000 - DAY; pts.push({ ts, v1: Math.round(20 + 60 * r()), btc: 70000, v2: i < 10 ? 30 + 40 * r() : null, v2_status: null, v1_origin: 'server', btc_ts: ts }); }
  pts.push({ ts: NOW - 2 * 3600000, v1: 25, btc: 70000, v2: 70, v1_origin: 'server', btc_ts: NOW }); return { ok: true, period: 'all', points: pts, series_status: {} }; }
const research = { ok: true, stage: 'research', points: [{ decision_ts: NOW - 3 * 3600000, status: 'OK', baseline_score: 40, research: { enhanced_score: 44 } }] };
const store = { version: 1, accounts: [{ id: 'a1', name: 'Exchange', kind: 'exchange' }], txs: [
  { id: 't1', account_id: 'a1', ts: NOW - 30 * DAY, type: 'deposit', asset: 'USD', qty: 100000 },
  { id: 't2', account_id: 'a1', ts: NOW - 29 * DAY, type: 'buy', asset: 'BTC', qty: 0.5, price: 60000, price_ccy: 'USD' },
  { id: 't3', account_id: 'a1', ts: NOW - 29 * DAY, type: 'buy', asset: 'ETH', qty: 4, price: 2500, price_ccy: 'USD' }], importRuns: [], snapshots: [] };
async function mock(ctx){
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Content-Type': 'application/json' };
  await ctx.route('https://api.hyperliquid.xyz/**', (r) => { const b = JSON.parse(r.request().postData() || '{}');
    if(b.type === 'allMids') return r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ BTC: '70000', ETH: '3000' }) });
    return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(candles(b.req.coin)) }); });
  await ctx.route('https://api.frankfurter.dev/**', (r) => r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ date: '2026-11-20', rate: 1.1 }) }));
  await ctx.route(/pulseworker-v2[^/]*\.workers\.dev/, (r) => { const u = new URL(r.request().url());
    if(u.pathname === '/api/sentiment-v2/comparison') return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(comparison()) });
    if(u.pathname === '/api/sentiment-v2/forecast-research') return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(research) });
    return r.fulfill({ status: 404, headers: cors, body: '{"ok":false,"error":"fixture"}' }); });
  await ctx.route('https://sentiment-ff75.quiquandon.workers.dev/**', (r) => r.fulfill({ status: 404, headers: cors, body: '{}' }));
  await ctx.addInitScript((s) => { if(!localStorage.getItem('cpv2_portfolio_v1')) localStorage.setItem('cpv2_portfolio_v1', s); }, JSON.stringify(store));
}
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await mock(ctx);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.accept());   // the "Refresh copy" confirmation
  await p.goto(BASE + '#portfolio/projection'); await p.waitForTimeout(1500);
  // QUI-18 PR 5b: no Projection tab; the old link opens Holdings with Projection details open
  ok((await p.$$eval('#areaTabs [role=tab]', (b) => b.map((x) => x.textContent.trim()).join('|'))) === 'Holdings|Capital|Planning', 'tabs: Holdings | Capital | Planning (no Projection tab)');
  ok(await p.evaluate(() => location.hash) === '#portfolio/holdings', '#portfolio/projection resolves to #portfolio/holdings');
  ok(await p.evaluate(() => document.getElementById('pfProjectionDetails').open && !document.getElementById('pf-holdings').classList.contains('hidden')), 'the old Projection link opens Holdings › Projection details');
  ok(await p.evaluate(() => ['pjChart', 'pjChartPresets', 'pjChartNote', 'pjChartEmpty', 'pjHorizonBtns', 'pjAnswer', 'pjTable', 'pjNotes', 'pjEval', 'pjCopyCard', 'pjCopyBtn', 'pjCopyNote']
    .every((id) => document.querySelectorAll('#' + id).length === 1 && document.getElementById('pfProjectionDetails').contains(document.getElementById(id)))), 'every projection element exists once, inside Projection details');
  ok(await p.evaluate(() => !document.getElementById('pf-projection')), 'no separate projection panel');
  ok(/No copy yet/.test(await p.textContent('#pjCopyNote')), 'no copy: explained, nothing projected');
  ok(await p.evaluate(() => document.getElementById('pjCopyCard').open), 'no copy: the copy card (bottom) is open');
  ok(await p.evaluate(() => { const c = document.getElementById('pjCopyCard'); return !!(c.compareDocumentPosition(document.getElementById('pjEval')) & Node.DOCUMENT_POSITION_PRECEDING); }), 'copy card is below the projection and the test');
  ok(await p.evaluate(() => { const c = document.getElementById('pjChart'); return !!(c.compareDocumentPosition(document.getElementById('pjTable')) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'chart is first, above the table');
  ok(await p.evaluate(() => localStorage.getItem('cpv2_portfolio_projection_v1') === null), 'no copy stored before the click');
  const before = await p.evaluate(() => localStorage.getItem('cpv2_portfolio_v1'));
  await p.click('#pjCopyBtn'); await p.waitForTimeout(3000);
  ok(/Copy made .* from 3 ledger rows/.test(await p.textContent('#pjCopyNote')), 'copy made from 3 rows');
  ok(await p.evaluate((b) => localStorage.getItem('cpv2_portfolio_v1') === b, before), 'accounting ledger unchanged');
  ok(/holdings \(now \$47,000\.00\) are projected between/.test(await p.textContent('#pjAnswer')), 'holdings only, cash excluded; answer sentence: ' + (await p.textContent('#pjAnswer')).slice(0, 160));
  const rows = await p.$$eval('#pjTable tbody tr', (t) => t.map((r) => r.children[0].textContent.trim()));
  ok(rows.join('|') === 'Neutral|Sentiment V1|Sentiment V2|Sentiment V2 research', 'four lines: ' + rows.join('|'));
  ok((await p.$$eval('#pjEval tbody tr', (t) => t.length)) === 6, 'evaluation: 3 lines × 2 horizons');
  ok(/As of the \d{4}-\d{2}-\d{2} close/.test(await p.textContent('#pjNotes')), 'as-of note');
  ok(await p.evaluate(() => document.getElementById('pjChartEmpty').classList.contains('hidden') && !!Chart.getChart('pjChart')), 'projection chart drawn');
  ok(await p.evaluate(() => Chart.getChart('pjChart').data.datasets.length === 9), 'chart: value + 4 lines + 4 bands');
  await p.reload(); await p.waitForTimeout(2500);
  ok(await p.evaluate(() => !document.getElementById('pfProjectionDetails').open), 'Projection details is collapsed by default on Holdings');
  await p.click('#pfProjectionDetails > summary'); await p.waitForTimeout(800);
  ok(/projected between/.test(await p.textContent('#pjAnswer')), 'opening Projection details renders the projection');
  ok(await p.evaluate(() => !document.getElementById('pjCopyCard').open), 'with a copy, the copy card is folded');
  await p.click('#pfProjectionDetails > summary'); await p.waitForTimeout(200);
  // Holdings (QUI-18 PR 5a): the hero chart carries the 1 and 7 day cone; the summary row replaces the projection tiles
  await p.click('#areaTabs [data-route="portfolio/holdings"]'); await p.waitForTimeout(2500);
  const row = await p.textContent('#pfProjRow');
  ok(/In 7 days · Neutral/.test(row) && /\$[\d,]+ – \$[\d,]+/.test(row) && /Sentiment V2/.test(row), 'holdings: 7-day Neutral range and the V2 median in the hero');
  ok(/From the projection copy/.test(row) && /not a forecast and not advice/.test(row), 'holdings projection says it comes from the copy');
  const hero = await p.evaluate(() => { const c = Chart.getChart('pfValueChart'); return c ? c.data.datasets.map((d) => d.label) : []; });
  ok(['neutral', 'neutral:p10', 'neutral:p90', 'v2'].every((k) => hero.includes(k)) && !hero.includes('v1'), 'hero chart: Neutral and V2 cones by default (' + hero.join(',') + ')');
  await p.click('[data-pj-line="v1"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => Chart.getChart('pfValueChart').data.datasets.some((d) => d.label === 'v1')), 'hero chart: the V1 toggle adds the V1 cone');
  const pj = await p.evaluate(() => { const t = pjTileModel(pjModels(), 7), d = Chart.getChart('pfValueChart').data.datasets.find((x) => x.label === 'v2'); return [t.v2.p50, d.data[2].y]; });
  ok(Math.abs(pj[0] - pj[1]) < 1e-6, 'hero cone uses the projection model\'s own 7-day V2 median (' + pj.map((x) => x.toFixed(2)).join(' = ') + ')');
  ok(!!(await p.$('#pfBtcChart')) && !/Loading/.test(await p.textContent('#pfBtcNote')), 'holdings: BTC forecast vs actual section rendered');
  await p.click('#pfProjRow .pfa-link'); await p.waitForTimeout(800);
  ok(await p.evaluate(() => document.getElementById('pfProjectionDetails').open && location.hash === '#portfolio/holdings'), 'the hero\'s "Projection details" link opens the section in place');
  await p.click('#pjHorizonBtns button[data-h="1"]'); await p.waitForTimeout(300);
  ok(/In 1 day/.test(await p.textContent('#pjAnswer')), '1-day horizon');
  // the ledger grows -> the copy is flagged out of date; "Refresh copy" replaces it
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('cpv2_portfolio_v1')); s.txs.push({ id: 't4', account_id: 'a1', ts: Date.now() - 86400000, type: 'buy', asset: 'BTC', qty: 0.1, price: 65000, price_ccy: 'USD' }); localStorage.setItem('cpv2_portfolio_v1', JSON.stringify(s)); });
  await p.reload(); await p.waitForTimeout(2500);
  await p.click('#pfProjectionDetails > summary'); await p.waitForTimeout(800);
  ok(/refresh the copy/.test(await p.textContent('#pjCopyNote')), 'stale copy flagged');
  await p.click('#pjCopyCard summary'); await p.click('#pjCopyBtn'); await p.waitForTimeout(2500);
  ok(/from 4 ledger rows/.test(await p.textContent('#pjCopyNote')), 'copy refreshed');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  const phone = await browser.newContext({ ...devices['iPhone 13'] }); await mock(phone);
  const q = await phone.newPage(); await q.goto(BASE + '#portfolio/projection'); await q.waitForTimeout(1500);
  await q.evaluate((s) => localStorage.setItem('cpv2_portfolio_projection_v1', JSON.stringify({ version: 1, kind: 'projection_copy', copied_at: Date.now(), source_rows: 3, accounts: s.accounts, txs: s.txs, fxRates: null })), store);
  await q.reload(); await q.waitForTimeout(3000);
  await q.click('#pfProjectionDetails > summary'); await q.waitForTimeout(1500);
  ok(/projected between/.test(await q.textContent('#pjAnswer')), 'phone: projection shown');
  ok(await q.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, 'phone: no horizontal page overflow');
  if(process.env.SHOT) await q.screenshot({ path: process.env.SHOT, fullPage: true });
  await browser.close();
  console.log(res.join('\n')); process.exit(res.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
