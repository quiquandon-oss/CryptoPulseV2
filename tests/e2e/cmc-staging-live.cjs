// LIVE browser check of Market Intelligence against the DEPLOYED staging Worker (?api=staging), no mocks: real CoinMarketCap
// data through pulseworker-v2-staging. Not part of CI (needs the staging deployment and spends a few cached CMC credits).
// The page is the PR build served locally, so production GitHub Pages is never changed.
// Run: SMOKE_OUT=<dir> node tests/e2e/cmc-staging-live.cjs http://127.0.0.1:8765/index.html
const { chromium } = require('playwright');
const path = require('path');
const BASE = (process.argv[2] || 'http://127.0.0.1:8765/index.html').split('#')[0].split('?')[0];
const OUT = process.env.SMOKE_OUT || require('os').tmpdir();
const res = []; const ok = (c, m) => res.push((c ? 'PASS ' : 'FAIL ') + m);

(async () => {
  const browser = await chromium.launch();
  const direct = [], prodCalls = [];
  for (const vp of [{ name: 'desktop', width: 1440, height: 1000 }, { name: 'tablet', width: 768, height: 1024 }, { name: 'phone', width: 360, height: 780 }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2 });
    ctx.on('request', (q) => { const u = q.url(); if (/coinmarketcap\.com/.test(u)) direct.push(u); if (/pulseworker-v2\.quiquandon/.test(u) && /\/api\/cmc\//.test(u)) prodCalls.push(u); });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE + '?api=staging#market');
    await p.waitForFunction(() => !/Loading/.test(document.getElementById('gmStatus').textContent), null, { timeout: 60000 });
    const st = await p.textContent('#gmStatus');
    ok(/CMC CONNECTED|SOME DATA STALE/.test(st), `${vp.name}: staging Worker connected (${st.trim().slice(0, 70)})`);
    const tiles = await p.waitForSelector('[data-gm-tile="mcap"]', { timeout: 30000 }).then(() => true, () => false);
    if (!tiles) { ok(false, `${vp.name}: no market tiles: staging CMC integration not available`); await p.screenshot({ path: path.join(OUT, `staging-live-${vp.name}-unavailable.png`) }); await ctx.close(); continue; }
    const tile = await p.textContent('[data-gm-tile="mcap"]');
    ok(/\$\d/.test(tile) && /LIVE|CACHED/.test(tile), `${vp.name}: live market cap tile (${tile.replace(/\s+/g, ' ').trim().slice(0, 50)})`);
    ok(await p.locator('[data-gm-pred]').count() === 3, `${vp.name}: BTC / ETH / LINK forecast rows`);
    ok(await p.locator('#gmProv tr[data-gm-prov]').count() >= 6, `${vp.name}: provenance rows`);
    await p.waitForTimeout(1500);
    ok(await p.evaluate(() => !!(window.Chart && Chart.getChart(document.getElementById('gmChart')))), `${vp.name}: chart rendered from live history`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, `${vp.name}: no horizontal scroll (${over} px)`);
    ok(errs.length === 0, `${vp.name}: no page errors ${errs.join(' | ')}`);
    await p.screenshot({ path: path.join(OUT, `staging-live-${vp.name}.png`), fullPage: vp.name !== 'desktop' });
    if (vp.name === 'desktop') {
      await p.screenshot({ path: path.join(OUT, 'staging-live-desktop-full.png'), fullPage: true });
      for (const area of ['portfolio', 'sentiment-v1', 'sentiment-v2', 'comparison']) {
        await p.click(`#areaNavDesktop [data-area="${area}"]`); await p.waitForTimeout(1500);
        ok((await p.evaluate(() => location.hash)).includes(area), `existing area still opens: ${area}`);
      }
      ok(errs.length === 0, 'no page errors while visiting existing areas');
    }
    await ctx.close();
  }
  ok(direct.length === 0, 'browser never calls coinmarketcap.com directly');
  ok(prodCalls.length === 0, 'with ?api=staging the page never calls /api/cmc on the production Worker');
  await browser.close();
  console.log(res.join('\n'));
  const failed = res.filter((r) => r.startsWith('FAIL'));
  console.log(`\n${res.length - failed.length}/${res.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
