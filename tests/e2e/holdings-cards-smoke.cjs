// Browser test of the phone Holdings tiles (owner request 2026-11-21) with synthetic data only; every external call is
// answered from fixtures. Phone: one tile per held asset (icon, quantity, value, paper P&L with % of invested, then
// price / avg cost / invested / locked-in P&L), the chevron expands share and accounts, no horizontal overflow.
// Desktop: the table stays and the tiles are hidden.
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
  // phone
  const ctx = await browser.newContext({ ...devices['Pixel 7'] }); await mock(ctx);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '#portfolio/holdings');
  await p.waitForFunction(() => document.querySelectorAll('#pfPosCards .pf-pos-card').length > 0 && !/\$0\.00/.test(document.querySelector('#pfPosCards').textContent), null, { timeout: 15000 }).catch(() => {});
  const cards = await p.$$eval('#pfPosCards .pf-pos-card', (c) => c.map((x) => ({ asset: x.dataset.asset, text: x.textContent.replace(/\s+/g, ' ').trim(), visible: !!x.offsetParent })));
  ok(cards.length === 3 && cards.every((c) => c.visible), `phone: one visible tile per held asset (${cards.map((c) => c.asset).join(',')})`);
  ok(await p.$eval('#pfPositions', (t) => !t.closest('table').offsetParent), 'phone: the desktop table is hidden');
  const link = (cards.find((c) => c.asset === 'LINK') || {}).text || '';
  const row = await p.$eval('#pfPosCards .pf-pos-card[data-asset="LINK"] .grid', (g) => [...g.children].map((c) => [...c.children].map((x) => x.textContent.trim()).join('=')).join('|'));
  ok(/LINK ?155\.05630506/.test(link) && /\$1,332\.3\d/.test(link), `phone: LINK tile shows quantity and value (${link.slice(0, 60)})`);
  ok(/−\$764\.\d\d \(−36\.4\d%\)/.test(link), `phone: paper P&L with % of invested (${(link.match(/−\$[\d.,]+ \([^)]*\)/) || [''])[0]})`);
  ok(/^Price=\$8\.5924\|Avg cost=\$13\.5\d+\|Invested=\$2,096\.\d\d\|Locked-in P&L=\+\$0\.00$/.test(row), `phone: price, avg cost, invested and locked-in P&L row (${row})`);
  ok(await p.$$eval('#pfPosCards .pf-pos-card', (c) => c.every((x) => x.querySelector('span[aria-hidden="true"]'))), 'phone: every tile has an asset icon');
  const btc = p.locator('#pfPosCards .pf-pos-card[data-asset="BTC"] button[aria-expanded]');
  await btc.click();
  ok((await btc.getAttribute('aria-expanded')) === 'true', 'phone: chevron expands the tile');
  const more = await p.$eval('#pfPosCards .pf-pos-card[data-asset="BTC"] [id^="pfPosMore"]', (d) => (d.offsetParent ? d.textContent : ''));
  ok(/% of the holdings value/.test(more) && /Exchange 0\.01/.test(more) && /Wallet 0\.01048294/.test(more), `phone: expanded tile shows share and accounts (${more.trim()})`);
  await btc.click();
  ok((await btc.getAttribute('aria-expanded')) === 'false', 'phone: chevron collapses the tile');
  ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, 'phone: no horizontal page overflow');
  if(process.env.SMOKE_SHOT) await p.locator('#pfPosCards').screenshot({ path: process.env.SMOKE_SHOT });
  ok(errs.length === 0, 'phone: no page errors ' + errs.join(' | '));
  await ctx.close();
  // narrow phone (360 px): nothing is cut off or overflows its tile
  const nctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await mock(nctx);
  const n = await nctx.newPage();
  await n.goto(BASE + '#portfolio/holdings');
  await n.waitForFunction(() => document.querySelectorAll('#pfPosCards .pf-pos-card').length === 3, null, { timeout: 15000 }).catch(() => {});
  const over = await n.$$eval('#pfPosCards .pf-pos-card', (c) => c.filter((x) => x.scrollWidth > x.clientWidth + 1 || [...x.querySelectorAll('p, span')].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible')).map((x) => x.dataset.asset));
  const rect = await n.$$eval('#pfPosCards .pf-pos-card', (c) => c.map((x) => { const r = x.getBoundingClientRect(); return [...x.querySelectorAll('*')].every((e) => { const q = e.getBoundingClientRect(); return q.width === 0 || (q.left >= r.left - 1 && q.right <= r.right + 1); }); }));
  // no two text boxes of the tile header overlap (quantity vs value / P&L pill)
  const clash = await n.$$eval('#pfPosCards .pf-pos-card > button', (bs) => bs.filter((b) => { const [left, right] = [b.children[1], b.children[2]].map((e) => e.getBoundingClientRect()); return left.right > right.left + 1; }).length);
  ok(clash === 0, `360 px: quantity and value columns do not overlap (${clash} tiles)`);
  ok(over.length === 0 && rect.every(Boolean), `360 px: every value fits inside its tile (${over.join(',') || 'ok'} / ${rect.join(',')})`);
  ok(await n.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, '360 px: no horizontal page overflow');
  if(process.env.SMOKE_SHOT) await n.locator('#pfPosCards').screenshot({ path: process.env.SMOKE_SHOT.replace(/\.png$/, '-360.png') });
  await nctx.close();
  // desktop
  const dctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await mock(dctx);
  const d = await dctx.newPage(); const derrs = []; d.on('pageerror', (e) => derrs.push(e.message));
  await d.goto(BASE + '#portfolio/holdings'); await d.waitForTimeout(2000);
  ok(await d.$eval('#pfPositions', (t) => !!t.closest('table').offsetParent) && (await d.$$eval('#pfPositions tr', (r) => r.length)) === 3, 'desktop: the table is shown with 3 rows');
  ok(await d.$eval('#pfPosCards', (h) => !h.offsetParent), 'desktop: the phone tiles are hidden');
  ok(derrs.length === 0, 'desktop: no page errors ' + derrs.join(' | '));
  await browser.close();
  console.log(res.join('\n'));
  const failed = res.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
