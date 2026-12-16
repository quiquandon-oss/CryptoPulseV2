// Evidence screenshots for QUI-45 cone PR: frozen QUI-44 extract (owner-authorised read, 13 Dec), real published
// chart_summary.json (with rows), Chronos-2 per-step path reproduced locally with the pinned model. 390×844.
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const [BASE, DATA_DIR, SUMMARY_FILE, OUT, LEDGER_OVERRIDE] = process.argv.slice(2);
const NOW = Date.parse('2026-12-13T21:30:00Z');
const csv = fs.readFileSync(path.join(DATA_DIR, 'btc_data.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
const prices = { prices: csv.map((c) => ({ ts: Number(c[1]), btc_price: Number(c[2]) })).filter((p) => p.ts <= NOW) };
const t24 = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'timesfm_24h.json'), 'utf8'));
const ledger = JSON.parse(fs.readFileSync(LEDGER_OVERRIDE || path.join(DATA_DIR, 'chronos_ledger.json'), 'utf8'));
ledger.forecasts = ledger.forecasts.filter((f) => (f.issued_ts || f.input_end_ts) <= NOW);
const SUMMARY = fs.readFileSync(SUMMARY_FILE, 'utf8');
async function mock(ctx){
  const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
  const j = (r, b, s = 200) => r.fulfill({ status: s, headers: cors, body: typeof b === 'string' ? b : JSON.stringify(b) });
  const last = prices.prices[prices.prices.length - 1].btc_price;
  await ctx.route('https://api.hyperliquid.xyz/**', (r) => j(r, /allMids/.test(r.request().postData() || '') ? { BTC: String(last) } : []));
  await ctx.route(/pulseworker-v2[^/]*\.workers\.dev/, (r) => { const u = new URL(r.request().url());
    if(u.pathname === '/research/timesfm-recent' && u.searchParams.get('horizon') === '24') return j(r, t24);
    if(u.pathname === '/chart-data') return j(r, prices); return j(r, { ok: false }, 404); });
  await ctx.route('https://sentiment-ff75.quiquandon.workers.dev/**', (r) => j(r, {}, 404));
  await ctx.route('https://raw.githubusercontent.com/**', (r) => { const u = r.request().url();
    if(/exp008-chronos\/.*ledger\.json$/.test(u)) return j(r, ledger);
    if(/qui44\/chart_summary\.json$/.test(u)) return j(r, SUMMARY); return j(r, {}, 404); });
  await ctx.route('https://api.frankfurter.dev/**', (r) => j(r, { date: '2026-12-01', rate: 1.1 }));
  const store = { version: 1, accounts: [{ id: 'a1', name: 'Exchange', kind: 'exchange' }], importRuns: [], snapshots: [],
    txs: [{ id: 't1', account_id: 'a1', ts: NOW - 50 * 86400000, type: 'buy', asset: 'BTC', qty: 0.01, price: 90000, price_ccy: 'USD' }] };
  await ctx.addInitScript((s) => { if(!localStorage.getItem('cpv2_portfolio_v1')) localStorage.setItem('cpv2_portfolio_v1', s); }, JSON.stringify(store));
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'] }); await mock(ctx);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.clock.setFixedTime(NOW);
  await p.goto(BASE + '#portfolio/holdings');
  await p.waitForSelector('#pfBtcDetails', { state: 'attached', timeout: 15000 });
  await p.evaluate(() => { for(let d = document.getElementById('pfBtcDetails'); d; d = d.parentElement) if(d.tagName === 'DETAILS' && !d.open){ d.open = true; d.dispatchEvent(new Event('toggle')); } renderPfBtc(); });
  await p.waitForSelector('#pfBtcSummary [data-qs-state]', { timeout: 15000 });
  await p.evaluate(() => document.querySelectorAll('body *').forEach((e) => { if(/^(fixed|sticky)$/.test(getComputedStyle(e).position)) e.style.visibility = 'hidden'; }));
  const tag = LEDGER_OVERRIDE ? '-fallback-no-path' : '';
  const periods = LEDGER_OVERRIDE ? ['24H'] : ['12H', '24H', '7D'];
  for(const k of periods){
    await p.click(`#pfBtcPeriods button[data-k="${k}"]`); await p.waitForTimeout(600);
    const info = await p.evaluate(() => ({ legend: (document.querySelector('#pfBtcLegend [data-fl-legend="cone"]') || {}).textContent || '(no cone)', note: document.getElementById('pfBtcNote').textContent,
      overflow: document.documentElement.scrollWidth > innerWidth + 1 }));
    console.log(k, JSON.stringify(info));
    const sec = await p.$('section[aria-labelledby="pfBtcTitle"]');
    await sec.screenshot({ path: path.join(OUT, `qui45-cone-390x844-${k}${tag}.png`) });
    // plot-only viewport crop too (what a phone shows first)
    await (await p.$('#pfBtcChart')).scrollIntoViewIfNeeded();
    await p.screenshot({ path: path.join(OUT, `qui45-cone-390x844-${k}${tag}-viewport.png`) });
  }
  if(!LEDGER_OVERRIDE){
    // every fold open: comparisons, how to read the bands, More, and the chart note
    await p.evaluate(() => document.querySelectorAll('#pfBtcSummary details, #pfBtcNote details').forEach((d) => { d.open = true; })); await p.waitForTimeout(300);
    const sec = await p.$('section[aria-labelledby="pfBtcTitle"]');
    await sec.screenshot({ path: path.join(OUT, 'qui45-cone-390x844-7D-all-expanded.png') });
    console.log('bands', await p.$eval('#pfBtcSummary [data-qs-bands]', (e) => e.textContent.replace(/\s+/g, ' ')));
  }
  console.log('errors', errs.length, errs.join('; '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
