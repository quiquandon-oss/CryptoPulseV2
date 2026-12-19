// QUI-49 G5 browser smoke: the research forecast tile in Sentiment V2 › Forecast and above Your coins in Portfolio › Holdings.
// The live feed URL (raw.githubusercontent.com research-data/qui49-live) is answered with the labelled fixture, so the
// default (live) code path is exercised offline; Worker requests get 503. Phone 390x844 and desktop.
// Run: node tests/e2e/qui49-forecast-smoke.cjs <page-url>   SMOKE_SHOT_DIR=dir saves 12H / 24H / 7D phone screenshots.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SMOKE_SHOT_DIR || '';
const FIXTURE = fs.readFileSync(path.join(__dirname, '..', '..', 'assets', 'qui49-live-fixture.json'), 'utf8');
const LIVE = /raw\.githubusercontent\.com\/quiquandon-oss\/PulseWorkerV2\/refs\/heads\/research-data\/qui49-live\/qui49_live\/latest\.json/;
const HYPERLIQUID = 'https://api.hyperliquid.xyz/info';
const ARCHIVE = /raw\.githubusercontent\.com\/quiquandon-oss\/PulseWorkerV2\/refs\/heads\/research-data\/qui49-live\/qui49_live\/issues\/\d+\.json/;
const WORKER = /^https:\/\/(pulseworker-v2(?:-staging)?|sentiment-ff75)\.quiquandon\.workers\.dev\//;
const res = []; const ok = (c, m) => res.push((c ? 'PASS ' : 'FAIL ') + m);

// The fixture re-dated so its origin is `ageMs` before now (no clock override: the app's own timers keep real time).
function archivedIssue(originTs) {
  const f = JSON.parse(FIXTURE), d = originTs - f.origin_ts;
  f.origin_ts += d; f.issued_at += d;
  f.history.forEach((h) => { h.ts += d; });
  f.records.forEach((r) => { r.origin_ts += d; r.target_ts = r.target_ts.map((t) => t + d); });
  return JSON.stringify(f);
}
function redated(ageMs) {
  const f = JSON.parse(FIXTURE), d = Date.now() - ageMs - f.origin_ts;
  f.origin_ts += d; f.issued_at += d;
  f.history.forEach((h) => { h.ts += d; });
  f.records.forEach((r) => { r.origin_ts += d; r.target_ts = r.target_ts.map((t) => t + d); });
  return JSON.stringify(f);
}

async function open(browser, viewport, hash, { liveStatus = 200, scale = 1, ageMs = 3 * 3600e3 } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale });
  const seen = { live: 0, actual: 0, errors: [] };
  await ctx.route(WORKER, (r) => r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '{"ok":false}' }));
  await ctx.route(LIVE, (r) => { seen.live++; return r.fulfill({ status: liveStatus, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: liveStatus === 200 ? redated(ageMs) : 'nope' }); });
  await ctx.route(ARCHIVE, (r) => { const ts=Number(r.request().url().match(/issues\/(\d+)\.json/)[1]); return r.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:archivedIssue(ts)}); });
  await ctx.route(HYPERLIQUID, (r) => {
    seen.actual++;
    const req = JSON.parse(r.request().postData() || '{}').req || {};
    const rows = [];
    for (let t = req.startTime + 3600e3, i = 0; t <= req.endTime; t += 3600e3, i++) rows.push({ t, c: String(46500 + (i % 5) * 35 - (i % 3) * 18) });
    return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(rows) });
  });
  const p = await ctx.newPage();
  // Pre-existing, unrelated: aurForecastEvidenceHtml throws when the Worker is offline (503 here); it happens with this
  // module blocked too. Every other page error fails the smoke.
  p.on('pageerror', (e) => { const st = String(e.stack || e); if (!/aurForecastEvidenceHtml/.test(st)) seen.errors.push(st.slice(0, 400)); });
  await p.goto(BASE + hash, { waitUntil: 'domcontentloaded' });
  return { ctx, p, seen };
}
const noHScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

(async () => {
  const browser = await chromium.launch();
  try {
    // 1. Phone, Forecast view, live path.
    {
      const { ctx, p, seen } = await open(browser, { width: 390, height: 844 }, '#sentiment-v2/aurora-forecast', { scale: SHOTS ? 2 : 1 });
      await p.waitForSelector('#q49Forecast svg.q5-chart', { timeout: 15000 });
      ok(seen.live === 1, 'one request to the live research feed (' + seen.live + ')');
      ok(await p.locator('#q49Forecast [data-q5="line-timesfm"]').count() === 1 && await p.locator('#q49Forecast [data-q5="line-chronos"]').count() === 1, 'TimesFM and Chronos lines drawn');
      ok(await p.locator('#q49Forecast [data-q5="band"]').count() === 1, 'Chronos range drawn');
      ok(await p.locator('#q49Forecast [data-q5="actual-live"]').count() === 1, 'actual BTC continues into the forecast cone');
      ok(await p.locator('#q49Forecast [data-q5="btc-trend"]').count() === 1, 'white linear BTC trend is drawn');
      ok(await p.locator('#q49Forecast [data-q5="btc-trend-projection"]').count() === 1, 'white BTC trend continues into the forecast as a dashed projection');
      ok(await p.locator('#q49Forecast details[data-q5="legend"]').count() === 1 && await p.locator('#q49Forecast details[data-q5="legend"]').evaluate((e) => !e.open), 'chart legend is collapsible and starts closed');
      ok(await p.locator('#q49Forecast [data-q5="previous-chronos"]').count() === 1, 'previous forecast vintage is overlaid');
      ok(await p.locator('#q49Forecast [data-q5="evolution"]').count() === 1, 'matched-target forecast evolution table is shown');
      ok(await p.locator('#q49Forecast .q5-card > table.q5-table tbody tr').count() === 4, 'four model/variant runs listed');
      ok(await p.locator('#q49Forecast .q5-banner').count() === 0, 'ready forecast has no redundant research/staleness banner');
      ok(await p.locator('#q49Forecast [data-q5="schedule"]').count() === 1, 'schedule details are shown in one compact collapsible tile');
      const schedule = await p.locator('#q49Forecast [data-q5="schedule"]').textContent();
      ok(/Forecast issue\s+\d{2}\/\d{2} \d{2}:\d{2}/.test(schedule) && /Next scheduled\s+\d{2}\/\d{2} \d{2}:\d{2}/.test(schedule) && /Previous issue\s+(?:\d{2}\/\d{2} \d{2}:\d{2}|Not available)/.test(schedule), 'issue, next and previous timestamps use Barcelona DD/MM HH:mm');
      ok(await p.locator('#q49Forecast [data-q5="schedule"]').evaluate((e) => !e.open), 'schedule details start collapsed');
      ok(await p.locator('#q49Forecast [data-q5="stale"]').count() === 0, 'fresh issue is not marked stale');
      const box = await p.evaluate(() => { const a = document.getElementById('afChart').getBoundingClientRect().top, b = document.getElementById('q49Forecast').getBoundingClientRect().top, c = document.getElementById('afScoreboard').getBoundingClientRect().top; return a < b && b < c; });
      ok(box, 'tile sits below the QUI-45 chart and above the scoreboard');
      ok(await noHScroll(p), 'no horizontal scroll at 390 px (12H default range shows 24H)');
      const shot = async (name) => { if (SHOTS) await (await p.$('#q49Forecast')).screenshot({ path: path.join(SHOTS, name) }); };
      await p.click('#q49Forecast [data-q5="range"][data-v="3H"]');
      ok(await p.getAttribute('#q49Forecast [data-q5="range"][data-v="3H"]', 'aria-pressed') === 'true', '3-hour chart window selected');
      await shot('qui49-g5-3H.png');
      await p.click('#q49Forecast [data-q5="range"][data-v="24H"]');
      await p.click('#q49Forecast [data-q5="horizon"][data-v="24h"]');
      ok(/Shown for reference only/.test(await p.textContent('#q49Forecast [data-q5="scorecard"]')), '24 h backtest is reference only');
      await shot('qui49-g5-24H.png');
      await p.click('#q49Forecast [data-q5="range"][data-v="7D"]');
      await p.click('#q49Forecast [data-q5="horizon"][data-v="12h"]');
      await shot('qui49-g5-7D.png');
      await p.click('#q49Forecast [data-q5="range"][data-v="30D"]');
      ok(await p.getAttribute('#q49Forecast [data-q5="range"][data-v="30D"]', 'aria-pressed') === 'true', '30-day chart window selected');
      await shot('qui49-g5-30D.png');
      ok(await noHScroll(p), 'no horizontal scroll after toggles');
      await p.click('#q49Forecast [data-q5="variant"][data-v="univariate"]');
      ok(await p.getAttribute('#q49Forecast [data-q5="variant"][data-v="univariate"]', 'aria-pressed') === 'true', 'price-only forecast variant selected');
      ok(await p.locator('#q49Forecast svg.q5-chart').count() === 1, 'chart remains rendered after variant change');
      await shot('qui49-g5-price-only.png');
      ok(seen.errors.length === 0, 'no page errors (phone) ' + seen.errors.join(' | '));
      await ctx.close();
    }
    // 2. Stale issue (9 h old).
    {
      const { ctx, p } = await open(browser, { width: 390, height: 844 }, '#sentiment-v2/aurora-forecast', { ageMs: 24 * 3600e3 });
      await p.waitForSelector('#q49Forecast svg.q5-chart', { timeout: 15000 });
      ok(await p.locator('#q49Forecast [data-q5="schedule"] [data-q5="stale"]').count() >= 1, '24-hour-old issue is marked stale in the compact schedule tile');
      await ctx.close();
    }
    // 3. Feed unavailable: tile says so, backtest still shown, page keeps working.
    {
      const { ctx, p, seen } = await open(browser, { width: 390, height: 844 }, '#sentiment-v2/aurora-forecast', { liveStatus: 404 });
      await p.waitForSelector('#q49Forecast [data-q5="state-unavailable"]', { timeout: 15000 });
      ok(true, 'unavailable state shown when the feed fails');
      ok(seen.errors.length === 0, 'no page errors (unavailable) ' + seen.errors.join(' | '));
      await ctx.close();
    }
    // 4. Portfolio › Holdings: collapsed copy, loaded on first open.
    {
      const { ctx, p, seen } = await open(browser, { width: 390, height: 844 }, '#sentiment-v2/aurora-forecast');
      // In Sentiment V2, the mobile bar is Decision / Forecast / Learning / More.
      // Portfolio is listed in the More sheet, so use that actual navigation path.
      await p.locator('#areaNavMobile #moreBtn').click();
      await p.locator('#moreSheet').waitFor({ state: 'visible', timeout: 5000 });
      await p.locator('#moreSheet [data-area="portfolio"]').click();
      await p.waitForFunction(() => location.hash.startsWith('#portfolio'), { timeout: 10000 });
      await p.waitForSelector('#view-portfolio:not(.hidden)', { state: 'visible', timeout: 15000 });
      await p.waitForSelector('#view-portfolio:not(.hidden) #pfQ49 svg.q5-chart', { state: 'visible', timeout: 15000 });
      ok(seen.live === 1, 'Portfolio forecast renders from the live feed');
      const holdingsOrder = await p.evaluate(() => {
        const chart = document.getElementById('pfQ49'), coins = document.getElementById('pfCoinsDetails');
        return !!chart && !!coins && chart.compareDocumentPosition(coins) & Node.DOCUMENT_POSITION_FOLLOWING;
      });
      ok(!!holdingsOrder, 'BTC forecast chart appears before Your coins');
      ok(await p.locator('#pfCoinsDetails').count() === 1, 'Your coins is a collapsible section');
      await p.locator('#pfCoinsDetails > summary').click();
      ok(await p.locator('#pfCoinsDetails').evaluate((e) => !e.open), 'Your coins can be collapsed');
      await p.locator('#pfCoinsDetails > summary').click();
      ok(await p.locator('#pfCoinsDetails').evaluate((e) => e.open), 'Your coins can be reopened');
      await p.evaluate(() => { document.querySelectorAll('#pf-holdings .pf-empty-hide').forEach((e) => e.classList.remove('pf-empty-hide')); document.getElementById('pfQ49').scrollIntoView(); });
      ok(await noHScroll(p), 'no horizontal scroll in Portfolio at 390 px');
      if (SHOTS) await (await p.$('#pfQ49')).screenshot({ path: path.join(SHOTS, 'qui49-g5-portfolio.png') });
      ok(seen.errors.length === 0, 'no page errors (portfolio) ' + seen.errors.join(' | '));
      await ctx.close();
    }
    // 5. Desktop.
    {
      const { ctx, p, seen } = await open(browser, { width: 1280, height: 900 }, '#sentiment-v2/aurora-forecast');
      await p.waitForSelector('#q49Forecast svg.q5-chart', { timeout: 15000 });
      ok(await noHScroll(p), 'no horizontal scroll on desktop');
      ok(seen.errors.length === 0, 'no page errors (desktop) ' + seen.errors.join(' | '));
      await ctx.close();
    }
  } catch (e) {
    ok(false, 'smoke crashed: ' + (e && e.stack || e));
  } finally {
    await browser.close();
  }
  console.log(res.join('\n'));
  const failed = res.filter((l) => l.startsWith('FAIL')).length;
  console.log(`${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
