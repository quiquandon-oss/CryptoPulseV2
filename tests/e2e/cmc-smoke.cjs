// Browser test of Market Intelligence (CoinMarketCap integration). PulseWorkerV2 /api/cmc/* is served from real responses
// recorded 2026-11-22 (tests/fixtures/cmc-api-2026-11-22.json); every other Worker route answers 404, so no production data
// is read. Also checks the disabled and outage states, the phone layout, and that the browser never calls CoinMarketCap.
// Run: node tests/e2e/cmc-smoke.cjs <page-url>
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8765/index.html';
const OUT = process.env.SMOKE_OUT || require('os').tmpdir();
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'cmc-api-2026-11-22.json'), 'utf8'));
// The fixture was recorded at a fixed time; the page now checks each dataset's age against its TTL, so shift every timestamp
// in the recorded responses to "now" (same relative ages as when recorded).
(function shift(){ const d = Date.now() - FX.market.generated_ts; const walk = (o) => { if(Array.isArray(o)) return o.forEach(walk); if(o && typeof o === 'object') for(const k of Object.keys(o)){ if(/(_ts|^ts)$/.test(k) && typeof o[k] === 'number' && o[k] > 1.7e12) o[k] += d; else walk(o[k]); } };
  for(const k of Object.keys(FX)) if(k !== '_note') walk(FX[k]); })();
const res = []; const ok = (c, m) => res.push((c ? 'PASS ' : 'FAIL ') + m);
const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };

async function mock(ctx, mode, seen){
  await ctx.route(/pulseworker-v2[^/]*\.workers\.dev/, (r) => {
    const u = new URL(r.request().url());
    seen.push(u.pathname + u.search);
    if(!u.pathname.startsWith('/api/cmc/')) return r.fulfill({ status: 404, headers: cors, body: '{"ok":false,"error":"fixture"}' });
    if(mode === 'down') return r.fulfill({ status: 503, headers: cors, body: '{"ok":false,"error":"cmc integration error"}' });
    if(mode === 'ratelimited') return r.fulfill({ status: 429, headers: { ...cors, 'Retry-After': '60' }, body: '{"ok":false,"error":"rate limit exceeded"}' });
    if(mode === 'stale' && u.pathname === '/api/cmc/market'){ const m = JSON.parse(JSON.stringify(FX.market)); m.provenance = m.provenance.map((p) => ({ ...p, state: 'stale', cache: 'd1', error: 'http_5xx', age_ms: 3 * 3600e3 })); return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(m) }); }
    if(mode === 'disabled' && u.pathname !== '/api/cmc/status') return r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ ok: false, enabled: false, state: 'disabled', reason: 'switched off (CMC_ENABLED = "0")' }) });
    const k = u.pathname.slice('/api/cmc/'.length);
    if(k === 'history'){ const range = u.searchParams.get('range'); const h = FX['history_' + range] || { ...FX.history_7D, range }; return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(h) }); }
    if(FX[k]) return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(FX[k]) });
    return r.fulfill({ status: 404, headers: cors, body: '{}' });
  });
  await ctx.route('https://api.hyperliquid.xyz/**', (r) => r.fulfill({ status: 200, headers: cors, body: '{}' }));
  await ctx.route('https://sentiment-ff75.quiquandon.workers.dev/**', (r) => r.fulfill({ status: 404, headers: cors, body: '{}' }));
  await ctx.route('https://api.frankfurter.dev/**', (r) => r.fulfill({ status: 503, headers: cors, body: '{}' }));
}

(async () => {
  const browser = await chromium.launch();
  const cmcDirect = [];
  // 1) desktop, live data
  {
    const seen = [];
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await ctx.addInitScript(() => { try{ localStorage.setItem('cpv2_mkt_mode', 'detailed'); }catch(e){} });   // these checks cover the expert sections; the beginner view has its own smoke
    ctx.on('request', (q) => { if(/coinmarketcap\.com/.test(q.url())) cmcDirect.push(q.url()); });
    await mock(ctx, 'ok', seen);
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE + '#market');
    await p.waitForSelector('[data-gm-tile="mcap"]', { timeout: 15000 });
    ok(await p.isVisible('#view-cmc'), 'Market Intelligence view is shown at #market');
    ok(await p.locator('nav >> text=Market Intelligence').count() > 0 || await p.locator('button[data-area="market"]').count() > 0, 'nav entry present');
    const mcap = await p.textContent('[data-gm-tile="mcap"]');
    ok(/\$2\.08T/.test(mcap) && /LIVE/.test(mcap), 'total market cap tile shows the recorded value and LIVE freshness: ' + mcap.replace(/\s+/g, ' ').trim());
    ok(/58\.8%/.test(await p.textContent('[data-gm-tile="dom"]')), 'BTC dominance tile');
    ok(/8/.test(await p.textContent('[data-gm-tile="fng"]')) && await p.locator('[data-gm-tile="fng"] svg').count() === 1, 'fear & greed value and gauge');
    ok((await p.getAttribute('[data-gm-regime]', 'data-gm-regime')) === 'neutral_mixed', 'regime from the recorded data (neutral_mixed)');
    ok(/no confidence figure/.test(await p.textContent('#gmRegime')), 'regime says no confidence figure exists');
    ok(await p.locator('#gmMovers tbody tr').count() === 5, 'five gainers');
    await p.click('#gmMoversTab button[data-v="losers"]');
    ok(/−/.test(await p.textContent('#gmMovers tbody')), 'losers tab shows negative moves');
    ok(await p.locator('[data-gm-pred]').count() === 3, 'three prediction rows (BTC, ETH, LINK)');
    const btcRow = await p.textContent('[data-gm-pred="BTC"]');
    ok(/MISS/.test(btcRow) && /CryptoPulse/.test(btcRow) && /CMC/.test(btcRow), 'BTC last resolved window: outcome and both sources');
    ok(/BTC only/.test(await p.textContent('[data-gm-pred="ETH"]')), 'Chronos-2 marked BTC only for ETH');
    ok(await p.locator('[data-gm-div]').count() === 3 && /Hyperliquid/.test(await p.textContent('[data-gm-div="BTC"]')), 'asset vs market cards with venue spread');
    ok(await p.locator('#gmInd details').count() === 8, 'eight documented indicators');
    ok(await p.locator('#gmProv tr[data-gm-prov]').count() >= 6, 'provenance table lists the datasets');
    ok(/Credits today/.test(await p.textContent('#gmUsage')) && /300/.test(await p.textContent('#gmUsage')), 'usage card shows credits against the ceiling');
    ok(/not for redistribution/.test(await p.textContent('#gmAttribution')), 'attribution and licence note');
    const attr = await p.$$eval('#view-cmc a.gm-attr', (as) => as.map((a) => ({ t: a.textContent.trim(), h: a.getAttribute('href'), vis: !!(a.offsetWidth || a.offsetHeight) })));
    ok(attr.length === 7 && attr.every((a) => a.t === 'Data provided by CoinMarketCap.com' && a.h === 'https://coinmarketcap.com' && a.vis), 'attribution "Data provided by CoinMarketCap.com" linked and visible on all 7 CMC sections');
    ok(/not affiliated with, sponsored by or endorsed by CoinMarketCap/.test(await p.textContent('#view-cmc')), 'non-endorsement statement visible');
    await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const c = document.getElementById('gmChart'); return c && c.width > 0 && !!window.Chart && !!Chart.getChart(c); }), 'chart rendered');
    ok(await p.locator('#gmChartBox .chart-fs-btn').count() === 1, 'full-screen control on the chart');
    ok(JSON.stringify(await p.$$eval('#gmRange button', (b) => b.map((x) => x.textContent))) === '["24H","7D","1M","Available (3M)"]', 'chart presets 24H / 7D / 1M / Available (3M) (no misleading "All")');
    await p.click('#gmRange button[data-v="7D"]'); await p.waitForTimeout(300);
    await p.click('#gmRange button[data-v="ALL"]'); await p.waitForTimeout(300);
    ok(seen.includes('/api/cmc/history?range=7D') && seen.includes('/api/cmc/history?range=3M'), 'range switch requests 7D, then All as 3M');
    ok(errs.length === 0, 'no page errors: ' + errs.join(' | '));
    await p.screenshot({ path: path.join(OUT, 'cmc-desktop.png'), fullPage: true });
    // other areas still work
    await p.click('button[data-area="portfolio"]');
    ok(await p.isVisible('#view-portfolio') || (await p.evaluate(() => location.hash)).includes('portfolio'), 'navigation to Portfolio still works');
    await ctx.close();
  }
  // 2) phone 360 px and tablet 768 px: no horizontal overflow; range buttons fit
  for (const vp of [{ name: 'phone', width: 360, height: 780 }, { name: 'tablet', width: 768, height: 1024 }]) {
    const seen = [];
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: true });
    await ctx.addInitScript(() => { try{ localStorage.setItem('cpv2_mkt_mode', 'detailed'); }catch(e){} });   // these checks cover the expert sections; the beginner view has its own smoke
    await mock(ctx, 'ok', seen);
    const p = await ctx.newPage();
    await p.goto(BASE + '#market');
    await p.waitForSelector('[data-gm-tile="mcap"]', { timeout: 15000 });
    await p.waitForTimeout(400);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, `${vp.name} ${vp.width} px: no horizontal page scroll (overflow ${over} px)`);
    const fits = await p.evaluate(() => { const g = document.getElementById('gmRange').getBoundingClientRect(); return g.right <= window.innerWidth + 1 && g.left >= -1; });
    ok(fits, `${vp.name}: range buttons (incl. "Available (3M)") stay inside the viewport`);
    ok(await p.locator('[data-gm-tile]').count() === 4 && await p.locator('[data-gm-pred]').count() === 3, `${vp.name}: tiles and forecast rows render`);
    const top = await p.$eval('#gmAttrTop a', (a) => { const r = a.getBoundingClientRect(); return { y: r.top, h: r.height, w: r.width, fs: parseFloat(getComputedStyle(a).fontSize) }; });
    ok(top.y >= 0 && top.y < 600 && top.h > 0 && top.fs >= 11, `${vp.name}: prominent attribution in the header, readable without scrolling (y=${Math.round(top.y)}px, ${top.fs}px)`);
    await p.screenshot({ path: path.join(OUT, `cmc-${vp.name}.png`), fullPage: true });
    await ctx.close();
  }
  // 2b) stale data: labelled STALE, never LIVE
  {
    const seen = [];
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(() => { try{ localStorage.setItem('cpv2_mkt_mode', 'detailed'); }catch(e){} });   // these checks cover the expert sections; the beginner view has its own smoke
    await mock(ctx, 'stale', seen);
    const p = await ctx.newPage();
    await p.goto(BASE + '#market');
    await p.waitForSelector('[data-gm-tile="mcap"]', { timeout: 15000 });
    ok(/SOME DATA STALE/.test(await p.textContent('#gmStatus')), 'stale: header says some data is stale');
    const tile = await p.textContent('[data-gm-tile="mcap"]');
    ok(/STALE/.test(tile) && !/LIVE/.test(tile), 'stale: tile labelled STALE, not LIVE');
    ok(await p.locator('#gmProv tr[data-gm-prov] >> text=STALE').count() >= 6, 'stale: provenance rows labelled STALE with their error');
    await p.screenshot({ path: path.join(OUT, 'cmc-stale.png') });
    await ctx.close();
  }
  // 3) integration switched off; 4) Worker failing: the view degrades, the app keeps working
  for (const mode of ['disabled', 'down', 'ratelimited']) {
    const seen = [];
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(() => { try{ localStorage.setItem('cpv2_mkt_mode', 'detailed'); }catch(e){} });   // these checks cover the expert sections; the beginner view has its own smoke
    await mock(ctx, mode, seen);
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE + '#market');
    await p.waitForFunction(() => !/Loading/.test(document.getElementById('gmStatus').textContent), null, { timeout: 15000 });
    const st = await p.textContent('#gmStatus');
    ok(mode === 'disabled' ? /DISABLED/.test(st) && /unaffected/.test(st) : mode === 'ratelimited' ? /UNAVAILABLE/.test(st) && /rate limit/.test(st) : /UNAVAILABLE/.test(st), `${mode}: status says so (${st.trim().slice(0, 90)})`);
    ok(await p.locator('[data-gm-tile]').count() === 0, `${mode}: no tiles with invented values`);
    ok(errs.length === 0, `${mode}: no page errors ${errs.join(' | ')}`);
    await p.click('button[data-area="comparison"]');
    ok((await p.evaluate(() => location.hash)).includes('comparison'), `${mode}: other areas still reachable`);
    if(mode === 'down') await p.screenshot({ path: path.join(OUT, 'cmc-down.png') });
    await ctx.close();
  }
  ok(cmcDirect.length === 0, 'the browser never calls coinmarketcap.com directly (key stays server-side)');
  await browser.close();
  console.log(res.join('\n'));
  const failed = res.filter((r) => r.startsWith('FAIL'));
  console.log(`\n${res.length - failed.length}/${res.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
