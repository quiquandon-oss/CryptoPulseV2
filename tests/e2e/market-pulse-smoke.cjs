// Browser test of Market Pulse, shown as "Market signals" on Portfolio › Holdings (QUI-18 PR 5a layout; 2026-11-22 model) with synthetic data only: Hyperliquid prices and
// candles, ECB rate, PulseWorkerV2 comparison / forecast-research / market-pulse bottom are all fixtures; V1 gets 404.
// Run: node tests/e2e/market-pulse-smoke.cjs <page-url>
const { chromium, devices } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:8765/index.html';
const OUT = process.env.SMOKE_OUT || require('os').tmpdir();
const res = []; const ok = (c, m) => res.push((c ? 'PASS ' : 'FAIL ') + m);
const DAY = 86400000, H = 3600000, NOW = Date.now(), seed = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
function candles(coin, falling){ const r = seed(coin.length * 977 + coin.charCodeAt(0)), out = []; let p = { BTC: 70000, ETH: 3000 }[coin] || 10;
  for(let i = 400; i >= 0; i--){ const t = Math.floor((NOW - i * DAY) / DAY) * DAY; p *= Math.exp(0.03 * (r() - 0.5)) * (falling && coin === 'BTC' && i > 0 && i <= 30 ? 1.01 : 1); out.push({ t, T: t + DAY - 1, s: coin, i: '1d', o: String(p), c: String(p), h: String(p), l: String(p), v: '1', n: 1 }); }
  return out; }
function comparison(o){ const r = seed(5), pts = [];
  for(let i = 120; i >= 1; i--){ const ts = NOW - i * DAY - 2 * H - (o.v1AgeH ? 2 * DAY : 0); pts.push({ ts, v1: Math.round(20 + 60 * r()), btc: 70000, v2: i < 10 ? 30 + 40 * r() : null, v1_origin: 'server', btc_ts: ts }); }
  pts.push({ ts: NOW - (o.v1AgeH || 2) * H, v1: 32, btc: 70000, v2: null, v1_origin: 'server', btc_ts: NOW });
  pts.push({ ts: NOW - 1 * H, v1: null, btc: 70000, v2: 68, v1_origin: 'server', btc_ts: NOW });
  return { ok: true, period: 'all', points: pts, series_status: {} }; }
const research = { ok: true, stage: 'research', points: [] };
const store = { version: 1, accounts: [{ id: 'a1', name: 'Exchange', kind: 'exchange' }], txs: [
  { id: 't1', account_id: 'a1', ts: NOW - 30 * DAY, type: 'deposit', asset: 'USD', qty: 100000 },
  { id: 't2', account_id: 'a1', ts: NOW - 29 * DAY, type: 'buy', asset: 'BTC', qty: 0.5, price: 60000, price_ccy: 'USD' },
  { id: 't3', account_id: 'a1', ts: NOW - 29 * DAY, type: 'buy', asset: 'ETH', qty: 4, price: 2500, price_ccy: 'USD' },
  { id: 't4', account_id: 'a1', ts: NOW - 29 * DAY, type: 'buy', asset: 'NEWT', qty: 100, price: 10, price_ccy: 'USD' }], importRuns: [], snapshots: [] };
async function mock(ctx, o = {}){
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Content-Type': 'application/json' };
  await ctx.route('https://api.hyperliquid.xyz/**', (r) => { const b = JSON.parse(r.request().postData() || '{}');
    if(b.type === 'allMids') return r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ BTC: o.falling ? '40000' : '70000', ETH: '3000', NEWT: '12' }) });
    if(b.req.coin === 'NEWT') return r.fulfill({ status: 200, headers: cors, body: '[]' });   // no history: held at today's price
    return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(candles(b.req.coin, o.falling)) }); });
  await ctx.route('https://api.frankfurter.dev/**', (r) => o.noFx ? r.fulfill({ status: 503, headers: cors, body: '{}' }) : r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ date: '2026-11-21', rate: 1.1 }) }));
  await ctx.route(/pulseworker-v2[^/]*\.workers\.dev/, (r) => { const u = new URL(r.request().url());
    if(u.pathname === '/api/sentiment-v2/comparison') return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(comparison(o)) });
    if(u.pathname === '/api/sentiment-v2/forecast-research') return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(research) });
    if(u.pathname === '/api/market-pulse/bottom') return o.bottom === 'error' ? r.fulfill({ status: 503, headers: cors, body: '{"ok":false,"error":"bottom score unavailable"}' })
      : r.fulfill({ status: 200, headers: cors, body: JSON.stringify(o.bottom || { ok: true, available: true, score: 82, ts: NOW - 40 * 60000, stale: false }) });
    return r.fulfill({ status: 404, headers: cors, body: '{"ok":false,"error":"fixture"}' }); });
  await ctx.route('https://sentiment-ff75.quiquandon.workers.dev/**', (r) => r.fulfill({ status: 404, headers: cors, body: '{}' }));
  await ctx.addInitScript((s) => { if(!localStorage.getItem('cpv2_portfolio_v1')) localStorage.setItem('cpv2_portfolio_v1', s); }, JSON.stringify(store));
}
const num = (t) => Number(String(t).replace(/[^0-9.]/g, ''));
async function page(browser, o, ctxOpts, makeCopy = true){
  const ctx = await browser.newContext(ctxOpts); await mock(ctx, o);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('dialog', (d) => d.accept());
  if(makeCopy){ await p.goto(BASE + '#portfolio/projection'); await p.waitForTimeout(1500); await p.click('#pjCopyBtn'); await p.waitForTimeout(2500); }
  await p.goto(BASE + '#portfolio/holdings'); await p.waitForTimeout(4000);
  return p;
}
(async () => {
  const browser = await chromium.launch();
  // ---------- phone, full data ----------
  for(const [label, opts] of [['412', { ...devices['Pixel 7'] }], ['360', { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }]]){
    const p = await page(browser, {}, opts);
    ok(await p.isVisible('#mpSection'), `${label}: Market signals visible on Holdings`);
    ok(await p.evaluate(() => !!(document.getElementById('pfKpis').compareDocumentPosition(document.getElementById('mpSection')) & Node.DOCUMENT_POSITION_FOLLOWING)), `${label}: Market signals sit below the portfolio hero (QUI-18 P1)`);
    const order = await p.$$eval('#mpBody [data-mp]', (e) => e.map((x) => x.dataset.mp).join('|'));
    ok(order === '2|1|bottom|ai', `${label}: order V2, V1, Market Bottom, AI Proposal (${order})`);
    ok(/V1 input/.test(await p.innerText('[data-mp="1"]')) && /V1 input/.test(await p.innerText('[data-mp="bottom"]')) && !/V1 input/.test(await p.innerText('[data-mp="2"]')), `${label}: V1 and Market bottom carry the V1 input label`);
    const mk = await p.$eval('[data-mp="2"] .pfa-smark', (e) => parseFloat(e.style.left));
    ok(mk === 68, `${label}: V2 marker at 68 on the 0-100 bar (${mk})`);
    const v1 = await p.innerText('[data-mp="1"]'), v2 = await p.innerText('[data-mp="2"]');
    ok(/32\s*\/100/.test(v1) && /BEARISH/i.test(v1), `${label}: V1 32 BEARISH`);
    ok(/68\s*\/100/.test(v2) && /BULLISH/i.test(v2), `${label}: V2 68 BULLISH`);
    const pr1 = num(await p.textContent('[data-mp-proj="1"]')), pr2 = num(await p.textContent('[data-mp-proj="2"]')), av = num(await p.textContent('[data-mp-avg]'));
    ok(pr1 > 30000 && pr2 > 30000, `${label}: V1 and V2 projections shown ($${pr1}, $${pr2})`);
    ok(Math.abs(av - (pr1 + pr2) / 2) <= 1, `${label}: AI Proposal = mean of the two (${av} vs ${(pr1 + pr2) / 2})`);
    const ai = await p.innerText('[data-mp="ai"]');
    ok(/average of V1 and V2/.test(ai) && /[+−]\$[\d,]+ \([+−]\d+\.\d\d%\)/.test(ai), `${label}: AI change in $ and % and the average label`);
    const meta = await p.innerText('[data-mp-meta]');
    ok(/2 of 3 assets modelled/.test(meta) && /NEWT held at today's price/.test(meta), `${label}: coverage exposed (asset without history)`);
    const bt = await p.innerText('[data-mp="bottom"]');
    ok(/82\s*\/100/.test(bt) && /(HIGH BOTTOM PROBABILITY|EARLY BOTTOM SETUP · PRICE STILL FALLING|EXTREME CAPITULATION)/i.test(bt) && /not a confirmed low/.test(meta), `${label}: Market Bottom 82, V1 stage, caveat`);
    ok(!/CONFIRMED\b(?! low)/.test(bt.replace('not a confirmed low', '')), `${label}: never says confirmed`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, `${label}: no horizontal overflow (${over}px)`);
    const clipped = await p.evaluate(() => [...document.querySelectorAll('#mpBody [data-mp-proj], #mpBody [data-mp-avg], #mpBody [data-mp-score]')].filter((e) => e.getBoundingClientRect().right > (e.closest('[data-mp]') || document.body).getBoundingClientRect().right + 1).length);
    ok(clipped === 0, `${label}: no value cut off (${clipped})`);
    const h = await p.evaluate(() => document.getElementById('mpSection').getBoundingClientRect().height);
    ok(h < 1000, `${label}: compact (${Math.round(h)} px tall)`);
    await p.screenshot({ path: `${OUT}/mp-${label}.png`, fullPage: false });
    if(label === '412'){
      await p.click('[data-mp-ccy="EUR"]'); await p.waitForTimeout(300);
      const e1 = num(await p.textContent('[data-mp-proj="1"]')), ea = num(await p.textContent('[data-mp-avg]'));
      ok(/€/.test(await p.textContent('[data-mp-avg]')) && Math.abs(e1 - pr1 / 1.1) <= 1 && Math.abs(ea - av / 1.1) <= 1, `EUR: converted with the ECB rate (${e1} ≈ ${(pr1 / 1.1).toFixed(0)})`);
      await p.reload(); await p.waitForTimeout(3500);
      ok((await p.getAttribute('[data-mp-ccy="EUR"]', 'aria-pressed')) === 'true', 'EUR choice remembered');
      await p.click('[data-mp-ccy="USD"]'); await p.waitForTimeout(300);
      ok(/\$/.test(await p.textContent('[data-mp-avg]')), 'back to USD');
      // the rest of Holdings still works
      ok((await p.$$eval('#pfCoins .pfa-crow[data-asset]', (c) => c.length)) >= 3 && /Market value/i.test(await p.innerText('#pfHeroValue')) && /Invested/.test(await p.innerText('#pfKpis')), 'coin rows and portfolio hero still render');
    }
    ok(p.errs.length === 0, `${label}: no page errors ${p.errs.join(' | ')}`);
    await p.context().close();
  }
  // ---------- degraded states ----------
  { const p = await page(browser, {}, { ...devices['Pixel 7'] }, false);
    const t = await p.innerText('#mpBody');
    ok(/32\s*\/100/.test(t) && /create the projection copy/.test(t), 'no copy: scores shown, projections say to create the copy');
    ok((await p.textContent('[data-mp-avg]')).trim() === '—' && /Unavailable/.test(await p.innerText('[data-mp="ai"]')), 'no copy: AI Proposal unavailable, no figure');
    await p.context().close(); }
  { const p = await page(browser, { v1AgeH: 40 }, { ...devices['Pixel 7'] });
    const v1 = await p.innerText('[data-mp="1"]');
    ok(/stale/.test(v1) && /older than 36 h/.test(await p.innerText('#mpBody')) && (await p.textContent('[data-mp-proj="1"]')).trim() === '—', 'stale V1: marked stale, no V1 projection');
    ok((await p.textContent('[data-mp-avg]')).trim() === '—' && /V1 projection unavailable/.test(await p.innerText('[data-mp="ai"]')), 'stale V1: AI Proposal not fabricated');
    await p.context().close(); }
  { const p = await page(browser, { bottom: { ok: true, available: false, reason: 'V1 has not logged a bottom score recently' } }, { ...devices['Pixel 7'] });
    const bt = await p.innerText('[data-mp="bottom"]');
    ok(/UNAVAILABLE/i.test(bt) && /—/.test(bt) && !/\b0\s*\/100/.test(bt), 'bottom missing: unavailable, not 0');
    await p.context().close(); }
  { const p = await page(browser, { bottom: { ok: true, available: true, score: 45, ts: NOW - 50 * H, stale: true } }, { ...devices['Pixel 7'] });
    const bt = await p.innerText('[data-mp="bottom"]');
    ok(/45\s*\/100/.test(bt) && /EARLY BOTTOM SETUP/i.test(bt) && /stale/.test(bt), 'bottom 45 stale: Early Bottom Setup, marked stale');
    await p.context().close(); }
  { const p = await page(browser, { bottom: 'error', noFx: true }, { ...devices['Pixel 7'] });
    ok(/UNAVAILABLE/i.test(await p.innerText('[data-mp="bottom"]')), 'bottom API error: unavailable');
    await p.click('[data-mp-ccy="EUR"]'); await p.waitForTimeout(300);
    ok((await p.textContent('[data-mp-avg]')).trim() === '—' && /EUR rate unavailable/.test(await p.innerText('#mpBody')), 'EUR without a rate: not shown, explained');
    ok(p.errs.length === 0, 'degraded: no page errors');
    await p.context().close(); }
  // ---------- long stage + large system text (owner screenshot 2026-11-22: the stage pill overlapped the title) ----------
  for(const [label, opts] of [['412 large text', { ...devices['Pixel 7'] }], ['360 large text', { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }]]){
    const p = await page(browser, { falling: true }, opts);
    await p.addStyleTag({ content: '#mpSection{zoom:1.2}' });   // like a phone's larger text setting await p.waitForTimeout(300);
    const bt = await p.innerText('[data-mp="bottom"]');
    ok(/EARLY BOTTOM SETUP · PRICE STILL FALLING/i.test(bt), `${label}: V1 falling rule applied (${bt.replace(/\s+/g, ' ').slice(0, 80)})`);
    const geo = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), card = r('[data-mp="bottom"]');
      const t = r('[data-mp-btitle]'), sc = r('[data-mp-bottom]'), st = r('[data-mp-stage]');
      const hit = (a, b) => a.left < b.right - 3 && b.left < a.right - 3 && a.top < b.bottom - 3 && b.top < a.bottom - 3;   // line boxes may touch
      return { overlap: hit(t, st) || hit(sc, st) || hit(t, sc), inside: st.right <= card.right + 1 && st.left >= card.left - 1, dbg: [t, sc, st, card].map((x) => [x.left, x.top, x.right, x.bottom].map(Math.round).join(',')).join(' / ') }; });
    ok(!geo.overlap && geo.inside, `${label}: title, score and stage do not overlap and stay inside the card ${geo.overlap || !geo.inside ? geo.dbg : ''}`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, `${label}: no horizontal overflow (${over}px)`);
    await p.$eval('[data-mp="bottom"]', (e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(200);
    await (await p.$('[data-mp="bottom"]')).screenshot({ path: `${OUT}/mp-${label.replace(/ /g, '-')}.png` });
    await p.context().close();
  }
  // ---------- desktop ----------
  { const p = await page(browser, {}, { viewport: { width: 1280, height: 900 } });
    ok(await p.isVisible('#mpSection') && num(await p.textContent('[data-mp-avg]')) > 30000, 'desktop: Market signals with the AI Proposal');
    await p.screenshot({ path: `${OUT}/mp-desktop.png` });
    ok(p.errs.length === 0, 'desktop: no page errors');
    await p.context().close(); }
  await browser.close();
  console.log(res.join('\n'));
  console.log(`\n${res.filter((r) => r.startsWith('PASS')).length} passed, ${res.filter((r) => r.startsWith('FAIL')).length} failed`);
  if(res.some((r) => r.startsWith('FAIL'))) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
