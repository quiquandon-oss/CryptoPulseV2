// Browser test of the Holdings coin rows (QUI-18 PR 5a, approved mockup 2 "Coins A") with synthetic data only; every
// external call is answered from fixtures. One row per held coin: value, gain / loss with % of invested, share, the price
// vs average-cost bar, invested and break-even; tap for quantity, locked-in gain / loss and accounts. Same rows on desktop.
// Run: node tests/e2e/holdings-cards-smoke.cjs <page-url>   (SMOKE_SHOT=file.png saves the phone screenshot)
const { chromium, devices } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:8765/index.html';
const res = []; const ok = (c, m) => res.push((c ? 'PASS ' : 'FAIL ') + m);
const DAY = 86400000, NOW = Date.now();
const PRICES = { BTC: '60034.5', ETH: '1683.25', LINK: '8.5924' };
const store = { version: 1, accounts: [{ id: 'a1', name: 'Exchange', kind: 'exchange' }, { id: 'a2', name: 'Wallet', kind: 'wallet' }], txs: [
  { id: 't1', account_id: 'a1', ts: NOW - 60 * DAY, type: 'buy', asset: 'LINK', qty: 155.05630506, price: 13.52, price_ccy: 'USD' },
  { id: 't2', account_id: 'a1', ts: NOW - 50 * DAY, type: 'buy', asset: 'BTC', qty: 0.01, price: 97216.21, price_ccy: 'USD' },
  { id: 't3', account_id: 'a2', ts: NOW - 49 * DAY, type: 'buy', asset: 'BTC', qty: 0.01048294, price: 97216.21, price_ccy: 'USD' },
  { id: 't4', account_id: 'a1', ts: NOW - 40 * DAY, type: 'buy', asset: 'ETH', qty: 0.03217848, price: 2224.88, price_ccy: 'USD' }], importRuns: [], snapshots: [] };
async function mock(ctx){
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Content-Type': 'application/json' };
  await ctx.route('https://api.hyperliquid.xyz/**', (r) => { const b = JSON.parse(r.request().postData() || '{}');
    if(b.type === 'allMids') return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(PRICES) });
    const c = PRICES[b.req && b.req.coin] || '1', out = [];
    for(let i = 30; i >= 0; i--){ const t = Math.floor((NOW - i * DAY) / DAY) * DAY; out.push({ t, T: t + DAY - 1, o: c, c, h: c, l: c, v: '1', n: 1 }); }
    return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(out) }); });
  await ctx.route('https://api.frankfurter.dev/**', (r) => r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ date: '2026-11-20', rate: 1.1 }) }));
  await ctx.route(/pulseworker-v2[^/]*\.workers\.dev/, (r) => r.fulfill({ status: 404, headers: cors, body: '{"ok":false,"error":"fixture"}' }));
  await ctx.route('https://sentiment-ff75.quiquandon.workers.dev/**', (r) => r.fulfill({ status: 404, headers: cors, body: '{}' }));
  await ctx.addInitScript((s) => { if(!localStorage.getItem('cpv2_portfolio_v1')) localStorage.setItem('cpv2_portfolio_v1', s); }, JSON.stringify(store));
}
(async () => {
  const browser = await chromium.launch();
  const rowsOf = (pg) => pg.$$eval('#pfCoins .pfa-crow[data-asset]', (c) => c.map((x) => ({ asset: x.dataset.asset, text: x.querySelector('summary').textContent.replace(/\s+/g, ' ').trim(), visible: !!x.offsetParent })));
  // phone
  const ctx = await browser.newContext({ ...devices['Pixel 7'] }); await mock(ctx);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '#portfolio/holdings');
  await p.waitForFunction(() => document.querySelectorAll('#pfCoins .pfa-crow[data-asset]').length === 3 && /\$1,332/.test(document.querySelector('#pfCoins').textContent), null, { timeout: 15000 }).catch(() => {});
  const rows = await rowsOf(p);
  ok(rows.length === 3 && rows.every((c) => c.visible), `phone: one visible row per held coin (${rows.map((c) => c.asset).join(',')})`);
  const link = (rows.find((c) => c.asset === 'LINK') || {}).text || '';
  ok(/\$1,332\.3\d/.test(link) && /51% of portfolio/.test(link), `phone: LINK row shows value and share (${link.slice(0, 70)})`);
  ok(/−\$764\.\d\d · −36\.4\d%/.test(link), `phone: gain / loss with % of invested (${(link.match(/−\$[\d.,]+ · [^ ]+/) || [''])[0]})`);
  ok(await p.locator('#pfCoins .pfa-compact-summary').count() === 1, 'phone: compact portfolio summary is shown once');
  const summary = await p.locator('#pfCoins .pfa-compact-summary').innerText();
  ok(!/Portfolio value/.test(summary) && !/Invested/.test(summary) && !/Unrealised P\/L/.test(summary), 'phone: summary does not repeat the hero value, invested and P/L figures');
  ok(/LINK/.test(summary) && /3 assets/.test(summary), `phone: summary keeps allocation and asset count (${summary.replace(/\s+/g, ' ').slice(0, 80)})`);
  ok(/Now \$8\.5924/.test(link) === false, 'phone: detailed price labels are not repeated in collapsed coin rows');
  const bar = await p.$eval('#pfCoins [data-asset="LINK"] .pfa-ctrack', (t) => ({ now: parseFloat(t.querySelector('.pfa-cnow').style.left), avg: parseFloat(t.querySelector('.pfa-cavg').style.left), gap: !!t.querySelector('.pfa-cgap.dn') }));
  ok(bar.now < bar.avg && bar.gap, `phone: the bar puts today's price left of the average cost, loss gap shown (${JSON.stringify(bar)})`);
  ok(await p.$$eval('#pfCoins .pfa-crow[data-asset]', (c) => c.every((x) => x.querySelector('.pfa-coin'))), 'phone: every row has a coin icon');
  const btc = p.locator('#pfCoins [data-asset="BTC"]');
  await btc.locator('summary').click();
  ok(await btc.evaluate((d) => d.open), 'phone: tapping a row opens its detail');
  const detail = await btc.locator('.pfa-crow-detail').innerText();
  const more = await btc.locator('.pfa-crow-more').innerText();
  ok(/Now \$60,034\.5/.test(detail) && /Avg cost \$97,216\.2/.test(detail) && /Invested/.test(detail) && /Break-even/.test(detail), 'phone: expanded detail shows price, average cost, invested and break-even');
  ok(/Quantity 0\.02048294/.test(more) && /Exchange 0\.01/.test(more) && /Wallet 0\.01048294/.test(more) && /locked-in \+\$0\.00/.test(more), `phone: detail shows quantity, locked-in and accounts (${more.trim()})`);
  await btc.locator('summary').click();
  ok(!(await btc.evaluate((d) => d.open)), 'phone: tapping again closes it');
  ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, 'phone: no horizontal page overflow');
  if(process.env.SMOKE_SHOT) await p.locator('#pfCoinsSec').screenshot({ path: process.env.SMOKE_SHOT });
  const fold = p.locator('#pfCoinsDetails');
  ok(/Your coins/.test(await fold.locator(':scope > summary').innerText()) && await fold.evaluate((d) => d.open), 'phone: Your coins is a tile that starts open');
  await fold.locator(':scope > summary').click();
  ok(!(await fold.evaluate((d) => d.open)) && !(await p.locator('#pfCoinsSec').isVisible()), 'phone: tapping the Your coins header collapses the tile');
  await p.reload(); await p.waitForSelector('#pfCoinsDetails');
  ok(!(await p.locator('#pfCoinsDetails').evaluate((d) => d.open)), 'phone: Your coins stays collapsed after a reload');
  await p.locator('#pfCoinsDetails > summary').click();
  ok(await p.locator('#pfCoinsDetails').evaluate((d) => d.open), 'phone: tapping again re-opens it');
  ok(errs.length === 0, 'phone: no page errors ' + errs.join(' | '));
  await ctx.close();
  // narrow phone (320 and 360 px): nothing is cut off or overflows its row
  for(const w of [320, 360]){
    const nctx = await browser.newContext({ viewport: { width: w, height: 780 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await mock(nctx);
    const n = await nctx.newPage();
    await n.goto(BASE + '#portfolio/holdings');
    await n.waitForFunction(() => document.querySelectorAll('#pfCoins .pfa-crow[data-asset]').length === 3, null, { timeout: 15000 }).catch(() => {});
    const out = await n.$$eval('#pfCoins .pfa-crow[data-asset]', (c) => c.filter((x) => { const r = x.getBoundingClientRect(); return [...x.querySelectorAll('summary *')].some((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.left < r.left - 1 || q.right > r.right + 1) || (e.tagName === 'B' && e.scrollWidth > e.clientWidth + 1); }); }).map((x) => x.dataset.asset));
    ok(out.length === 0, `${w} px: every figure fits inside its row (${out.join(',') || 'ok'})`);
    const clash = await n.$$eval('#pfCoins .pfa-crow-top', (t) => t.filter((x) => { const [l, r] = [x.children[1], x.children[2]].map((e) => e.getBoundingClientRect()); return l.right > r.left + 1; }).length);
    ok(clash === 0, `${w} px: name and value columns do not overlap (${clash} rows)`);
    ok(await n.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, `${w} px: no horizontal page overflow`);
    if(process.env.SMOKE_SHOT) await n.locator('#pfCoinsSec').screenshot({ path: process.env.SMOKE_SHOT.replace(/\.png$/, `-${w}.png`) });
    await nctx.close();
  }
  // desktop: the same rows (one design at every width), no table
  const dctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await mock(dctx);
  const d = await dctx.newPage(); const derrs = []; d.on('pageerror', (e) => derrs.push(e.message));
  await d.goto(BASE + '#portfolio/holdings'); await d.waitForTimeout(2500);
  const drows = await rowsOf(d);
  ok(drows.length === 3 && drows.every((r) => r.visible), 'desktop: the same three coin rows are shown');
  ok(!(await d.$('#pfPositions')) && !(await d.$('#pfAllocChart')), 'desktop: the old table and allocation chart are gone');
  ok(derrs.length === 0, 'desktop: no page errors ' + derrs.join(' | '));
  await browser.close();
  console.log(res.join('\n'));
  const failed = res.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
