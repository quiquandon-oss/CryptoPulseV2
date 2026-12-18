// QUI-53 browser smoke: the owner-only ETF Flows area. Desktop and phone, fixture mode (?etfFixture=1, labelled
// illustrative) and the default public mode (owner-access-required, no request). Worker requests are answered locally
// (503 for anything not needed); the test fails if any request reaches the owner-only research route.
// Run: node tests/e2e/qui53-etf-smoke.cjs <page-url>      SMOKE_SHOT_DIR=dir saves desktop and phone screenshots.
const { chromium, devices } = require('playwright');
const path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SMOKE_SHOT_DIR || '';
const res = []; const ok = (c, m) => res.push((c ? 'PASS ' : 'FAIL ') + m);
const WORKER = /^https:\/\/(pulseworker-v2(?:-staging)?|sentiment-ff75)\.quiquandon\.workers\.dev\//;

async function page(browser, opts, query) {
  const ctx = await browser.newContext(opts);
  const seen = { research: [], errors: [] };
  await ctx.route(WORKER, (r) => {
    if (/\/api\/research\/cryptoetf/.test(r.request().url())) seen.research.push(r.request().url());
    return r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '{"ok":false}' });
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => seen.errors.push(String(e)));
  await p.goto(BASE + query + '#etf-flows', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#view-etf:not(.hidden)', { timeout: 15000 });
  return { ctx, p, seen };
}
const noHScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
// Select the control visible at the current breakpoint: compact tile on phones,
// existing table link on desktop. Both intentionally share the same selection action.
const assetAction = (p, symbol, label) => label === 'phone'
  ? p.locator(`button.etf-asset-tile[data-etf-select="${symbol}"]`)
  : p.locator(`[data-etf="asset-table"] button.etf-link[data-etf-select="${symbol}"]`);

(async () => {
  const browser = await chromium.launch();
  try {
    // 1. Public default: no data request, owner-access-required state, no token UI.
    {
      const { ctx, p, seen } = await page(browser, { viewport: { width: 1280, height: 900 } }, '');
      await p.waitForSelector('[data-etf="state-owner-access-required"]', { timeout: 10000 });
      ok(true, 'public mode shows the owner-access-required state');
      ok(await p.locator('#view-etf input[type=password], #view-etf input[type=text]').count() === 0, 'no token or text input in the ETF view');
      ok(seen.research.length === 0, 'public mode makes no request to /api/research/cryptoetf');
      ok(await p.getAttribute('[data-etf="owner-view-link"]', 'href') === 'https://pulseworker-v2.quiquandon.workers.dev/research-lab/etf-flows', 'public mode links to the Worker owner view');
      ok(seen.errors.length === 0, 'no page errors (public) ' + seen.errors.join(' | '));
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'qui53-public-desktop.png'), fullPage: false });
      await ctx.close();
    }
    // 2. Fixture on desktop: banner, KPIs, dynamic table, missing asset, asset detail on demand.
    for (const [label, opts] of [['desktop', { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }], ['phone', { ...devices['iPhone 13'] }]]) {
      const { ctx, p, seen } = await page(browser, opts, '?etfFixture=1');
      const mobile = label === 'phone';
      const assetGrid = p.locator('[data-etf="asset-grid"]');
      const assetTable = p.locator('[data-etf="asset-table"]');
      await p.waitForSelector(mobile ? '[data-etf="asset-grid"]' : '[data-etf="asset-table"]', { state: 'visible', timeout: 10000 });
      ok(await assetGrid.isVisible() === mobile, `${label}: ${mobile ? 'mobile tile grid visible' : 'mobile tile grid hidden'}`);
      ok(await assetTable.isVisible() === !mobile, `${label}: ${mobile ? 'desktop table hidden' : 'desktop table visible'}`);
      if (mobile) {
        const columns = await assetGrid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
        ok(columns === 2, 'phone: ETF tiles render in exactly two columns');
        ok(await p.locator('button.etf-asset-tile').count() === 8, 'phone: all 8 fixture assets render as compact tiles');
      }
      ok(await p.locator('[data-etf="fixture-banner"]').isVisible(), `${label}: illustrative-fixture banner visible`);
      ok(/Illustrative fixture — not live data/.test(await p.locator('[data-etf="fixture-banner"]').innerText()), `${label}: banner text says not live data`);
      ok(await p.locator('[data-etf^="kpi-"]').count() === 4, `${label}: four overview KPIs`);
      ok(await p.locator(mobile ? 'button.etf-asset-tile' : '[data-etf-asset]').count() === 8, `${label}: all 8 fixture assets listed dynamically`);
      const doge = mobile ? p.locator('button.etf-asset-tile[data-etf-select="DOGE"]') : p.locator('[data-etf-asset="DOGE"]');
      ok(/not published/.test(await doge.innerText()), `${label}: DOGE shown as not published, not zero`);
      ok(await p.locator('[data-etf="partial"]').isVisible(), `${label}: partial-coverage banner`);
      const hyp = mobile ? p.locator('button.etf-asset-tile[data-etf-select="HYP"] .etf-tile-head b') : p.locator('[data-etf-asset="HYP"] button');
      ok(await hyp.innerText() === 'HYPE', `${label}: HYP displayed as HYPE`);
      ok(await p.locator('[data-etf="asset-detail"]').count() === 0, `${label}: no fund history requested before a selection`);
      await assetAction(p, 'BTC', label).click();
      await p.waitForSelector('[data-etf="history-chart"]', { timeout: 10000 });
      ok(await p.locator('[data-etf="history-chart"] rect[data-kind="placeholder"]').count() === 4, `${label}: 4 weekend placeholders drawn flat`);
      ok(await p.locator('[data-etf="fund-table"] [data-etf-fund]').count() === 3, `${label}: 3 BTC funds in the directory`);
      ok(/not published/.test(await p.locator('[data-etf-fund="ILLBC"]').innerText()), `${label}: unpublished fund fields shown as not published`);
      ok(await noHScroll(p), `${label}: no horizontal page scroll`);
      if (SHOTS) {
        await p.locator('#view-etf').screenshot({ path: path.join(SHOTS, `qui53-fixture-${label}.png`) });
      }
      await assetAction(p, 'LINK', label).click();
      await p.waitForSelector('[data-etf="history-empty"]', { timeout: 10000 });
      ok(true, `${label}: asset without fixture history shows the empty state`);
      ok(seen.research.length === 0, `${label}: fixture mode makes no request to the research route`);
      ok(seen.errors.length === 0, `${label}: no page errors ${seen.errors.join(' | ')}`);
      await ctx.close();
    }
    // 3. Forecast route still renders its own view (regression guard for the navigation change).
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await ctx.route(WORKER, (r) => r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '{"ok":false}' }));
      const p = await ctx.newPage();
      await p.goto(BASE + '#sentiment-v2/aurora-forecast', { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('#view-aur-forecast:not(.hidden)', { timeout: 15000 });
      ok(await p.locator('#view-etf').isHidden(), 'Forecast route shows the Forecast view and hides ETF Flows');
      await ctx.close();
    }
  } catch (e) { res.push('FAIL exception ' + (e && e.stack || e)); }
  await browser.close();
  console.log(res.join('\n'));
  const failed = res.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
