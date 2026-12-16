// QUI-45 browser smoke: the CryptoPulse V2 research layer on the Portfolio › Holdings BTC forecast-vs-actual chart.
// Synthetic forecasts and prices only (no production data); the research summary is the published chart_summary.json
// without its per-forecast rows (tests/fixtures/qui44-chart-summary-norows.json).
// Run: node tests/e2e/qui45-chart-smoke.cjs <page-url>
//   SMOKE_SHOT_DIR=dir   saves 390×844 screenshots of the chart card. The app has one (dark) theme: the second capture only
//                        sets the OS preference to light, to check nothing breaks; it is not a light-theme rendering.
//   QS_EXTRACT_DIR=dir   (manual evidence only) serves a local frozen QUI-44 extract instead of the synthetic data, with
//                        the clock fixed at QS_NOW (ISO); never used in CI.
const { chromium, devices } = require('playwright');
// Fonts (Google Fonts) load normally; only Worker, GitHub raw, Hyperliquid and FX requests are answered locally.
const fs = require('fs'), path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8765/index.html';
const res = []; const ok = (c, m) => res.push((c ? 'PASS ' : 'FAIL ') + m);
const MIN = 60000, HR = 3600000, DAY = 86400000;
const EXTRACT = process.env.QS_EXTRACT_DIR || '';
const NOW = EXTRACT ? Date.parse(process.env.QS_NOW || '2026-12-13T21:30:00Z') : Math.floor(Date.now() / MIN) * MIN;
const SUMMARY = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'qui44-chart-summary-norows.json'), 'utf8');
const px = (t) => Math.round(90000 + 1500 * Math.sin(t / (9 * HR)));

function synthetic(){
  const gapAt = NOW - DAY;                                          // target of T4: no price within ±20 min
  const prices = [];
  for(let t = NOW - 6 * DAY; t <= NOW - 5 * MIN; t += 10 * MIN) if(Math.abs(t - gapAt) > 20 * MIN) prices.push({ ts: t, btc_price: px(t) });
  const tf = (id, origin, lag) => ({ id, coin: 'BTC', horizon_hours: 24, input_end_ts: origin, ts: origin + lag, target_ts: origin + DAY, price_at_prediction: px(origin),
    forecast_price: px(origin) * 1.01, predicted_return_pct: 1, direction: 'UP', model_version: 'timesfm-2.5-200m' });
  const timesfm = [tf(1, NOW - 5 * DAY, 5 * MIN), tf(2, NOW - 4 * DAY, 5 * MIN), tf(3, NOW - 4 * DAY, 40 * MIN), tf(4, NOW - 3 * DAY, 3 * HR), tf(5, NOW - 2 * DAY, 5 * MIN),
    tf(6, NOW - 30 * HR, 5 * MIN), tf(7, NOW - 10 * HR, 5 * MIN)];
  const ch = (id, origin, lag) => ({ id: 'BTC_24h_' + id, coin: 'BTC', horizon_hours: 24, input_end_ts: origin, issued_ts: origin + lag, target_ts: origin + DAY, price_at_prediction: px(origin),
    forecast_median: px(origin) * 0.995, forecast_q10: px(origin) * 0.98, forecast_q90: px(origin) * 1.02, predicted_return_pct: -0.5, direction: 'DOWN', status: 'pending',
    forecast_file: 'forecasts/BTC/24h/' + id + '.json', model_id: 'amazon/chronos-2', model_revision_resolved: '29ec3766aaaa' });
  const chronos = [ch('c1', NOW - 5 * DAY, 10 * MIN), ch('c2', NOW - 4 * DAY, 10 * MIN), ch('c2dup', NOW - 4 * DAY, 50 * MIN), ch('c5', NOW - 30 * HR, 10 * MIN)];
  // Synthetic 21-level per-step path (PR #258 shape) on the latest live forecast: 8 steps of 3 h, widening with the step,
  // the last step's 0.1 / 0.5 / 0.9 equal to the headline q10 / median / q90 exactly.
  const c5 = chronos[3], LV = [0.01, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.99];
  c5.step_ms = 3 * HR; c5.forecast_horizon_steps = 8; c5.quantile_path_levels = LV;
  c5.quantile_path = Array.from({ length: 8 }, (_, k) => LV.map((q) => {
    if(k === 7 && q === 0.1) return c5.forecast_q10; if(k === 7 && q === 0.5) return c5.forecast_median; if(k === 7 && q === 0.9) return c5.forecast_q90;
    const f = (k + 1) / 8, c = c5.price_at_prediction + (c5.forecast_median - c5.price_at_prediction) * f;
    return q <= 0.5 ? c - (c5.forecast_median - c5.forecast_q10) * Math.sqrt(f) * (0.5 - q) / 0.4 : c + (c5.forecast_q90 - c5.forecast_median) * Math.sqrt(f) * (q - 0.5) / 0.4; }));
  return { prices: { prices }, t24: { ok: true, coin: 'BTC', horizon_hours: 24, forecasts: timesfm }, ledger: { forecasts: chronos } };
}
function fromExtract(){
  const csv = fs.readFileSync(path.join(EXTRACT, 'btc_data.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
  return { prices: { prices: csv.map((c) => ({ ts: Number(c[1]), btc_price: Number(c[2]) })) },
    t24: JSON.parse(fs.readFileSync(path.join(EXTRACT, 'timesfm_24h.json'), 'utf8')), ledger: JSON.parse(fs.readFileSync(path.join(EXTRACT, 'chronos_ledger.json'), 'utf8')) };
}
const DATA = EXTRACT ? fromExtract() : synthetic();
async function mock(ctx, { summary = true, qpath = true } = {}){
  const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
  const j = (r, body, status = 200) => r.fulfill({ status, headers: cors, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const lastPx = DATA.prices.prices.length ? DATA.prices.prices[DATA.prices.prices.length - 1].btc_price : px(NOW);
  await ctx.route('https://api.hyperliquid.xyz/**', (r) => j(r, r.request().postData() && /allMids/.test(r.request().postData()) ? { BTC: String(lastPx) } : []));
  await ctx.route(/pulseworker-v2[^/]*\.workers\.dev/, (r) => { const u = new URL(r.request().url());
    if(u.pathname === '/research/timesfm-recent' && u.searchParams.get('horizon') === '24') return j(r, DATA.t24);
    if(u.pathname === '/chart-data') return j(r, DATA.prices);
    return j(r, { ok: false, error: 'fixture' }, 404); });
  await ctx.route('https://sentiment-ff75.quiquandon.workers.dev/**', (r) => j(r, {}, 404));
  await ctx.route('https://raw.githubusercontent.com/**', (r) => { const u = r.request().url();
    if(/research-data\/exp008-chronos\/.*ledger\.json$/.test(u)) return j(r, qpath ? DATA.ledger : { ...DATA.ledger, forecasts: DATA.ledger.forecasts.map(({ quantile_path, quantile_path_levels, ...f }) => f) });
    if(/research-data\/qui44-chart-summary\/qui44\/chart_summary\.json$/.test(u)) return summary ? j(r, SUMMARY) : j(r, '404: Not Found', 404);
    return j(r, {}, 404); });
  await ctx.route('https://api.frankfurter.dev/**', (r) => j(r, { date: '2026-12-01', rate: 1.1 }));
  // A synthetic one-line portfolio: the Holdings cards (and this chart) are hidden while the portfolio is empty.
  const store = { version: 1, accounts: [{ id: 'a1', name: 'Exchange', kind: 'exchange' }], importRuns: [], snapshots: [],
    txs: [{ id: 't1', account_id: 'a1', ts: NOW - 50 * DAY, type: 'buy', asset: 'BTC', qty: 0.01, price: 90000, price_ccy: 'USD' }] };
  await ctx.addInitScript((s) => { if(!localStorage.getItem('cpv2_portfolio_v1')) localStorage.setItem('cpv2_portfolio_v1', s); }, JSON.stringify(store));
}
async function openChart(p){
  if(EXTRACT) await p.clock.setFixedTime(NOW);
  await p.goto(BASE + '#portfolio/holdings');
  await p.waitForSelector('#pfBtcDetails', { state: 'attached', timeout: 15000 });
  await p.evaluate(() => { for(let d = document.getElementById('pfBtcDetails'); d; d = d.parentElement) if(d.tagName === 'DETAILS' && !d.open){ d.open = true; d.dispatchEvent(new Event('toggle')); }
    if(typeof renderPfBtc === 'function') renderPfBtc(); });
  await p.waitForSelector('#pfBtcSummary [data-qs-state]', { timeout: 15000 });
  await p.click('#pfBtcPeriods button[data-k="7D"]'); await p.waitForTimeout(400);
  await p.evaluate(() => document.getElementById('pfBtcDetails').scrollIntoView());
}
const chartInfo = (p) => p.evaluate(() => { const c = _fl.charts.pfBtcChart, by = (l) => c.data.datasets.find((d) => d.label === l);
  const pts = (d) => (d ? d.data.filter((x) => x && x.y !== null) : []);
  return { diamonds: pts(by('Actual at target')).length, bands: pts(by('Chronos-2 q10–q90')).filter((_, i) => i % 2 === 0).map((x) => x.x),
    tf: pts(by('TimesFM 2.5')).filter((x) => x.part === 'origin').length, ch: pts(by('Chronos-2')).filter((x) => x.part === 'origin').length,
    excl: c.data.datasets.filter((d) => /\(excluded\)/.test(d.label)).reduce((s, d) => s + pts(d).filter((x) => x.part === 'origin').length, 0) }; });
(async () => {
  const browser = await chromium.launch();
  for(const scheme of ['dark', 'light']){
    const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: scheme });
    await mock(ctx); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await openChart(p);
    const L = scheme === 'dark' ? '390×844 dark' : '390×844 dark theme, OS light preference';
    const strip = await p.$eval('#pfBtcSummary', (e) => ({ state: e.querySelector('[data-qs-state]').dataset.qsState, text: e.textContent,
      visible: [...e.querySelector('[data-qs-state]').children].filter((x) => !x.matches('[data-qs-more]')).map((x) => x.textContent).join(' '),
      cmp: [...e.querySelectorAll('[data-qs-cmp]')].map((x) => [x.dataset.qsCmp, x.dataset.established]), chips: [...e.querySelectorAll('[data-qs-chip]')].map((x) => x.textContent),
      models: e.querySelectorAll('[data-qs-model]').length }));
    ok(strip.state === 'ok' && /CryptoPulse V2 research · not financial advice/.test(strip.text), `${L}: research header shown`);
    ok(strip.models === 2 && /n 68 eligible/.test(strip.text) && /median APE 1\.54%/.test(strip.text) && /P90 APE 4\.57%/.test(strip.text) && /no-change median 1\.26%/.test(strip.text), `${L}: 24 h figures as published (TimesFM n 68, median 1.54%, P90 4.57%, no-change 1.26%)`);
    ok(JSON.stringify(strip.cmp) === JSON.stringify([['timesfm_vs_no_change', 'true'], ['chronos_vs_no_change', 'false'], ['timesfm_vs_chronos', 'false']]), `${L}: only TimesFM vs no-change is established at 24 h`);
    ok(strip.chips[0] === 'Timing: not measurable' && /too few to judge/.test(strip.chips[1] || ''), `${L}: timing and q10–q90 chips`);
    ok(!/\b(winner|best|beats|outperform|grade|rating|badge)\b/i.test(strip.visible), `${L}: no winner, grade or rating wording outside the method panel (which only says buckets are not a grade)`);
    const lg = await p.$$eval('#pfBtcLegend [data-fl-legend]', (x) => x.map((e) => e.dataset.flLegend).join('|'));
    const LG = EXTRACT ? 'actual|live|timesfm|chronos|band|target|marks|marks2' : 'actual|live|timesfm|chronos|band|cone|target|marks|marks2';
    ok(lg === LG && /Plotted in window:/.test(await p.textContent('#pfBtcLegend')), `${L}: legend order ${lg}, counts labelled "plotted in window"`);
    if(!EXTRACT){
      const cone = await p.evaluate(() => { const c = _fl.charts.pfBtcChart, d = c.data.datasets.find((x) => x.label === QS_CONE_EXTENT);
        return { pts: d ? d.data.length : 0, legend: (document.querySelector('#pfBtcLegend [data-fl-legend="cone"]') || {}).textContent || '', note: document.getElementById('pfBtcNote').textContent }; });
      ok(cone.pts === 18, `${L}: cone extent covers origin + 8 steps (lo/hi points ${cone.pts})`);
      ok(/latest 24 h range, per 3 h step/.test(cone.legend) && /q05–q95, q10–q90, q25–q75/.test(cone.note), `${L}: 7D window labels the cone as the latest 24 h forecast`);
      ok(/price at that step, not the chance of touching it earlier/.test(cone.note) && /No percentages are shown/.test(cone.note) && /lines between steps are visual only/.test(cone.note), `${L}: note states the terminal-price event and no percentages`);
      ok(!/\d\s*%/.test(cone.legend + cone.note.slice(cone.note.indexOf('Shaded:'))), `${L}: no probability percentage in the cone legend or note`);
      const fold = await p.evaluate(() => { const n = document.getElementById('pfBtcNote'), d = n.querySelector('details[data-fl-note-more]'), c = document.querySelector('#pfBtcSummary details[data-qs-fold="cmp"]');
        return { lead: (n.querySelector('[data-fl-note-lead]') || {}).textContent || '', noteClosed: !!d && !d.open, cmpClosed: !!c && !c.open, cmpSum: c ? c.querySelector('summary').textContent : '' }; });
      ok(fold.noteClosed && /not the chance of touching it earlier\. No percentages\./.test(fold.lead), `${L}: chart note collapsed by default; the lead keeps the cone event and "No percentages"`);
      ok(fold.cmpClosed && /Matched comparisons \(n \d+\): 1 of 3 established/.test(fold.cmpSum), `${L}: comparisons collapsed by default with "1 of 3 established" visible (${fold.cmpSum})`);
      await p.click('#pfBtcSummary details[data-qs-fold="cmp"] summary'); await p.click('#pfBtcNote details summary');
      await p.evaluate(() => _qs.rerender.pfBtcChart()); await p.waitForTimeout(200);
      ok(await p.evaluate(() => document.querySelector('#pfBtcSummary details[data-qs-fold="cmp"]').open && document.querySelector('#pfBtcNote details').open), `${L}: opened folds stay open across a re-render`);
      await p.click('#pfBtcSummary details[data-qs-fold="cmp"] summary'); await p.click('#pfBtcNote details summary');
      ok(await p.$eval('#pfBtcSummary [data-qs-bands]', (e) => e.dataset.qsBands) === 'unavailable', `${L}: rows-free summary → bands state "unavailable", no bands invented`);
    }
    if(!EXTRACT){
      const a = await chartInfo(p);
      ok(a.tf === 5 && a.ch === 3 && a.excl === 0, `${L}: only live forecasts drawn by default (TimesFM ${a.tf}, Chronos-2 ${a.ch}, excluded ${a.excl})`);
      ok(a.diamonds === 3, `${L}: diamonds only where a price lies within ±5 min of the target (${a.diamonds}; the gap target and the pending one have none)`);
      ok(a.bands.length === 3, `${L}: one q10–q90 bar per drawn Chronos-2 forecast (${a.bands.length})`);
      ok(/Show excluded \(3\)/.test(await p.textContent('#pfBtcSummary [data-qs-excl]')), `${L}: "Show excluded (3)" (duplicate, stale, duplicate Chronos-2)`);
      await p.click('#pfBtcSummary [data-qs-excl]'); await p.waitForTimeout(300);
      const b = await chartInfo(p);
      ok(b.excl === 3 && b.diamonds === 4 && await p.getAttribute('#pfBtcSummary [data-qs-excl]', 'aria-pressed') === 'true' && await p.$('#pfBtcLegend [data-fl-legend="excluded"]'), `${L}: Show excluded draws the 3 excluded forecasts in grey (diamonds ${b.diamonds})`);
      ok(b.bands.length === 4 && new Set(b.bands).size === 4, `${L}: two Chronos-2 bars on the same target sit side by side, not on top of each other`);
      await p.click('#pfBtcSummary [data-qs-excl]'); await p.waitForTimeout(300);
      ok((await chartInfo(p)).excl === 0, `${L}: Hide excluded restores the default`);
      const tip = await p.evaluate(() => { const c = _fl.charts.pfBtcChart, d = c.data.datasets.find((x) => x.label === 'TimesFM 2.5'), i = d.data.findIndex((x) => x.part === 'forecast');
        return c.options.plugins.tooltip.callbacks.label({ raw: d.data[i], dataset: d, parsed: { y: d.data[i].y } }); });
      ok(Array.isArray(tip) && tip.some((l) => /^Eligible: live forecast/.test(l)) && tip.some((l) => /^APE \d+\.\d\d% · no-change APE/.test(l)), `${L}: tooltip shows eligibility, APE and no-change APE`);
    }
    await p.click('#pfBtcSummary [data-qs-more] summary');
    ok(/586aee4e71a2407012843ab7544b58dfc0229159/.test(await p.textContent('#pfBtcSummary [data-qs-more]')), `${L}: More panel names the frozen scorecard commit`);
    await p.click('#pfBtcSummary [data-qs-more] summary');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${L}: no horizontal overflow`);
    if(process.env.SMOKE_SHOT_DIR){ fs.mkdirSync(process.env.SMOKE_SHOT_DIR, { recursive: true });
      // The app's fixed navigation bars would overlap an element capture: hide them for the screenshot only.
      await p.evaluate(() => document.querySelectorAll('body *').forEach((e) => { if(/^(fixed|sticky)$/.test(getComputedStyle(e).position)) e.style.visibility = 'hidden'; }));
      const sec = await p.$('section[aria-labelledby="pfBtcTitle"]');
      await sec.screenshot({ path: path.join(process.env.SMOKE_SHOT_DIR, `qui45-pf-btc-390x844-${scheme === 'dark' ? 'dark' : 'dark-theme-os-light-pref'}${EXTRACT ? '-frozen-extract' : '-synthetic'}.png`) }); }
    ok(errs.length === 0, `${L}: no page errors ${errs.join('; ')}`);
    await ctx.close();
  }
  // Summary unavailable: the strip says so and the chart still applies the rules.
  const ctx = await browser.newContext({ ...devices['iPhone 13'] }); await mock(ctx, { summary: false }); const p = await ctx.newPage();
  await openChart(p);
  ok(await p.$eval('#pfBtcSummary [data-qs-state]', (e) => e.dataset.qsState) === 'unavailable' && /could not be loaded/.test(await p.textContent('#pfBtcSummary')), 'summary 404: strip says unavailable, no figures invented');
  if(!EXTRACT) ok((await chartInfo(p)).diamonds === 3, 'summary 404: chart still uses the ±5 min actual');
  await ctx.close();
  // No stored per-step path (forecasts issued before PR #258): no cone, the q10–q90 bar stays, the note says why.
  if(!EXTRACT){ const c2 = await browser.newContext({ ...devices['iPhone 13'] }); await mock(c2, { qpath: false }); const q = await c2.newPage();
    await openChart(q);
    const f = await q.evaluate(() => ({ cone: !!_fl.charts.pfBtcChart.data.datasets.find((x) => x.label === QS_CONE_EXTENT), legend: !!document.querySelector('#pfBtcLegend [data-fl-legend="cone"]'), note: document.getElementById('pfBtcNote').textContent }));
    ok(!f.cone && !f.legend && /has no stored per-step range/.test(f.note) && (await chartInfo(q)).bands.length === 3, 'no quantile_path: no cone, q10–q90 bars kept, fallback note shown');
    await c2.close(); }
  await browser.close();
  console.log(res.join('\n'));
  const failed = res.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
