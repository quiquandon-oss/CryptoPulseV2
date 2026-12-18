// Browser smoke test for the nine-area navigation and the global chart standard (OD-08).
// Read-only. Worker API answers come from tests/fixtures/stage2-api.json.gz (SMOKE_API=fixtures, the default), so a run
// reads no production D1; SMOKE_API=record refreshes the fixture, SMOKE_API=live runs against production (see api-fixtures.cjs).
// Run: node tests/e2e/stage2-smoke.cjs <page-url>   e.g. http://127.0.0.1:8765/index.html or https://quiquandon-oss.github.io/CryptoPulseV2/index.html
const { chromium, devices } = require('playwright');
const path = require('path');
const { attachApiFixtures, saveApiFixtures } = require('./api-fixtures.cjs');
const FIXTURE = path.join(__dirname, '..', 'fixtures', 'stage2-api.json.gz');
const apiStates = [];
const BASE = process.argv[2] || 'http://127.0.0.1:8765/index.html';
const OUT = process.env.SMOKE_OUT || require('os').tmpdir();
const results = []; const ok = (c, m) => { results.push((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const browser = await chromium.launch();
  // ---------- desktop ----------
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  apiStates.push(await attachApiFixtures(ctx, FIXTURE));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|CORS|raw\.githubusercontent|api\.github\.com|fonts\./i.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);
  const labels = await page.$$eval('#areaNavDesktop [data-area]', bs => bs.map(b => b.textContent.trim()));
  ok(labels.join('|') === 'Portfolio|Sentiment V2|Market Intelligence|ETF Flows|Research|Alerts|Settings', 'desktop nav has seven areas (QUI-53 adds ETF Flows); no Sentiment V1 or Model Comparison menu (QUI-18): ' + labels.join(', '));
  ok(!(await page.content()).includes('>Forecasting Lab<'), 'no "Forecasting Lab" label anywhere');
  ok(page.url().endsWith('#portfolio/holdings'), 'default route: Portfolio (' + page.url().split('#')[1] + ')');
  ok(await page.isVisible('#view-portfolio'), 'Portfolio visible on landing');
  await page.goto(BASE.split('#')[0] + '#research/knn-forecast', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(4000);
  ok(await page.isVisible('#view-dashboard') && !(await page.isVisible('#view-sentiment')), 'Research > k-NN Forecast shows the k-NN forecast engine (V1-sentiment inputs)');
  ok(await page.isVisible('#researchV1Note') && /V1 sentiment/.test(await page.textContent('#researchV1Note')), 'k-NN Forecast shows the "V1 input" notice');
  ok(await page.isVisible('#foufiCard') && !(await page.isVisible('#v1Card')), 'k-NN Forecast shows the Foufi card (D5), not the V1 chart');
  ok((await page.getAttribute('#rangeTabs [data-range="24H"]', 'aria-pressed')) === 'true', 'price chart: 24H selected by default');
  ok((await page.$$eval('#rangeTabs [data-range]', bs => bs.map(b => b.textContent.trim()).join('|'))) === '24H|7D|1M|All', 'price chart presets 24H|7D|1M|All');
  await page.click('#fullscreenBtn'); await page.waitForTimeout(300);
  ok(await page.$eval('#chartSection', e => e.classList.contains('fixed')), 'price chart enters full screen');
  ok((await page.getAttribute('#fullscreenBtn', 'aria-label')) === 'Exit full screen', 'exit label shown');
  await page.screenshot({ path: OUT + '/d-overview-fullscreen.png' });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(!(await page.$eval('#chartSection', e => e.classList.contains('fixed'))), 'Esc exits full screen');
  ok((await page.getAttribute('#rangeTabs [data-range="24H"]', 'aria-pressed')) === 'true', 'range preserved after full screen');
  await page.click('#rangeTabs [data-range="7D"]'); await page.waitForTimeout(200);
  ok((await page.getAttribute('#rangeTabs [data-range="7D"]', 'aria-pressed')) === 'true', 'switch to 7D stays selected');
  // each area
  const areaViews = { portfolio: ['portfolio'], 'sentiment-v2': ['decision'], research: ['experiments'], alerts: ['alerts'], settings: ['settings'] };
  for (const [a, v] of Object.entries(areaViews)) {
    await page.click(`#areaNavDesktop [data-area="${a}"]`); await page.waitForTimeout(a === 'sentiment-v2' ? 3500 : 1200);
    let vis = true; for (const x of v) vis = vis && await page.isVisible('#view-' + x);
    const others = await page.$$eval('[id^="view-"]', (els, v) => els.filter(e => !v.includes(e.id.slice(5)) && !e.classList.contains('hidden') && e.offsetParent !== null).map(e => e.id), v);
    ok(vis && others.length === 0, `area ${a}: #view-${v.join('+')} visible, others hidden ${others.length ? '(also: ' + others.join(',') + ')' : ''}`);
    await page.screenshot({ path: OUT + `/d-${a}.png`, fullPage: false });
  }
  ok(await page.$('#areaNavDesktop [data-area="learning"]') === null && await page.$('#view-learningblock') === null, 'Learning & Audit is not a frontend destination any more');
  // Sentiment V2 · QUI-17 Aurora four-screen IA
  await page.click('#areaNavDesktop [data-area="sentiment-v2"]'); await page.waitForTimeout(1500);
  ok((await page.$$eval('#areaTabs [role="tab"]', bs => bs.map(b => b.textContent.trim()).join('|'))) === 'Decision|Forecast|Learning|More', 'Sentiment V2 tabs Decision|Forecast|Learning|More');
  ok((await page.$$('#areaTabs .area-tab-group')).length === 0, 'Aurora tabs have no legacy group labels');
  ok(await page.isVisible('#view-decision'), 'Decision is the default V2 screen');
  await page.click('#areaTabs [data-route="sentiment-v2/aurora-forecast"]'); await page.waitForTimeout(6000);
  ok(page.url().endsWith('#sentiment-v2/aurora-forecast') && await page.isVisible('#view-aur-forecast'), 'Aurora Forecast screen is reachable');
  ok(await page.isVisible('#afEvidence') && await page.isVisible('#afScoreboard') && await page.isVisible('#afTechnical'), 'Aurora Forecast evidence, scoreboard and technical panels render');
  ok(await page.$('#afChart') !== null && await page.$('#afTechChart') !== null, 'Aurora Forecast retains price and technical charts');
  await page.screenshot({ path: OUT + '/d-forecast.png' });
  await page.click('#areaTabs [data-route="sentiment-v2/aurora-learning"]'); await page.waitForTimeout(6000);
  ok(page.url().endsWith('#sentiment-v2/aurora-learning') && await page.isVisible('#view-aur-learning'), 'Aurora Learning screen is reachable');
  ok(await page.isVisible('#alProgress') && await page.isVisible('#alSentimentTrack') && await page.isVisible('#view-qui11'), 'Learning contains progress, sentiment track record and the existing QUI-11 panel');
  ok(await page.$('#alAccuracy') && await page.$('#alTrackRows') && await page.$('#q11Body'), 'Learning screen data containers are present');
  ok(!(await page.isVisible('#view-decisions')), 'P5 Decisions history is not exposed as a screen');
  await page.screenshot({ path: OUT + '/d-learning.png' });
  await page.click('#areaTabs [data-route="sentiment-v2/aur-more"]'); await page.waitForTimeout(500);
  ok(await page.isVisible('#view-aur-more') && (await page.textContent('#view-aur-more')).includes('Other areas stay unchanged'), 'Aurora More keeps other product areas outside the V2 redesign');
  await page.click('#areaNavDesktop [data-area="research"]'); await page.waitForTimeout(1500);
  ok((await page.$$eval('#areaTabs [role="tab"]', bs => bs.map(b => b.textContent.trim()).join('|'))) === 'Experiments|Comparison|k-NN Forecast|k-NN History|Trader', 'Research tabs Experiments|Comparison|k-NN Forecast|k-NN History|Trader');
  ok((await page.$$eval('#areaTabs .v1-dot', (d) => d.filter((x) => x.getBoundingClientRect().width >= 5 && getComputedStyle(x).backgroundColor === 'rgb(245, 158, 11)').length)) === 3 && !(await page.isVisible('#researchV1Note')), 'desktop: three V1-input tabs show a visible amber V1 dot; no notice on Experiments');
  await page.click('#areaTabs [data-route="research/knn-history"]'); await page.waitForTimeout(3500);
  ok(await page.isVisible('#view-lab') && await page.isVisible('#view-history') && await page.isVisible('#researchV1Note'), 'Research > k-NN History: prediction history and the model challenger (Lab), with the V1 notice');
  await page.click('#areaTabs [data-route="research/trader"]'); await page.waitForTimeout(800);
  ok(await page.isVisible('#traderCard') && !(await page.isVisible('#view-sentiment')) && await page.isVisible('#researchV1Note'), 'Trader Analysis under Research, with the V1 notice');
  // legacy links (QUI-18 route matrix)
  for (const [h, want] of [['#forecast', 'sentiment-v2/aurora-forecast'], ['#lab', 'research/knn-history'], ['#dashboard', 'research/knn-forecast'], ['#overview', 'research/knn-forecast'], ['#experiments', 'research/experiments'], ['#history', 'research/knn-history'], ['#learning', 'research/knn-history'],
    ['#sentiment-v1', 'research/comparison'], ['#sentiment-v1/trader', 'research/trader'], ['#sentiment-v1/bogus', 'sentiment-v2/decision'], ['#comparison', 'research/comparison']]) {
    await page.goto(BASE + h, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(800);
    ok(page.url().endsWith('#' + want), `legacy ${h} -> #${want}`);
  }
  await page.goto(BASE + '#research/comparison', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(4500);
  ok(await page.isVisible('#view-comparison') && await page.isVisible('#v1Details') && !(await page.$eval('#v1Details', (d) => d.open)), 'G2: "V1 sentiment over time" is a collapsed section of Research > Comparison');
  await page.click('#v1Details > summary'); await page.waitForTimeout(800);
  ok(await page.$eval('#v1Chart', (c) => c.getBoundingClientRect().width > 100 && c.getBoundingClientRect().height > 100), 'G2: the V1 chart has a real size once the section opens');
  ok((await page.$eval('#v1Presets [aria-pressed="true"]', b => b.textContent.trim())) === '24H', 'V1 chart default 24H');
  ok(!/Loading/.test(await page.textContent('#v1Status')), 'V1 status resolved: ' + (await page.textContent('#v1Status')).slice(0, 90));
  ok(await page.$('#v1Chart') && await page.$eval('#v1Summary', e => e.children.length) === 2, 'V1 summary rendered (reading first, then readings in range)');
  await page.screenshot({ path: OUT + '/d-sentiment-v1.png' });
  const cmp = await page.textContent('#cmpSummary');
  ok(!/^Loading/.test(cmp), 'comparison resolved: ' + cmp.replace(/\s+/g, ' ').slice(0, 140));
  await page.screenshot({ path: OUT + '/d-comparison.png' });
  await page.goto(BASE + '#sentiment-v2/overview', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(800);
  ok(page.url().endsWith('#sentiment-v2/aurora-forecast') && await page.isVisible('#view-aur-forecast'), 'legacy V2 Overview redirects into Aurora Forecast');
  // refresh button works (no error)
  await page.click('#refreshBtn'); await page.waitForTimeout(1500);
  ok(true, 'refresh button clicked without page error');
  ok(errors.length === 0, 'no page/console errors' + (errors.length ? ': ' + errors.slice(0, 5).join(' || ') : ''));
  // ---------- phone ----------
  const pctx = await browser.newContext({ ...devices['iPhone 13'] });
  apiStates.push(await attachApiFixtures(pctx, FIXTURE));
  const p = await pctx.newPage();
  const perr = []; p.on('pageerror', e => perr.push(e.message));
  await p.goto(BASE, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3500);
  ok(!(await p.isVisible('#areaNavDesktop')), 'phone: desktop nav hidden');
  const mob = await p.$$eval('#areaNavMobile button', bs => bs.map(b => b.textContent.trim()));
  ok(mob.length === 4, 'phone bar has 4 items (QUI-18 D4): ' + mob.join(','));
  await p.click('#moreBtn'); await p.waitForTimeout(300);
  ok(await p.isVisible('#moreSheet'), 'phone: More sheet opens');
  await p.screenshot({ path: OUT + '/m-more.png' });
  await p.click('#moreSheet [data-area="settings"]'); await p.waitForTimeout(500);
  ok(p.url().endsWith('#settings') && await p.isVisible('#view-settings') && !(await p.isVisible('#moreSheet')), 'phone: More → Settings');
  await p.goto(BASE + '#sentiment-v2/forecast', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(6000);
  ok(p.url().endsWith('#sentiment-v2/aurora-forecast') && await p.isVisible('#view-aur-forecast'), 'phone: legacy Forecast redirects to Aurora Forecast');
  let overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(overflow <= 1, 'phone: no horizontal page overflow on Forecast (' + overflow + 'px)');
  await p.screenshot({ path: OUT + '/m-forecast.png' });
  await p.goto(BASE + '#sentiment-v2/aurora-learning', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(6000);
  overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(overflow <= 1, 'phone: no horizontal page overflow on Learning (' + overflow + 'px)');
  ok(await p.isVisible('#alProgress') && await p.isVisible('#alSentimentTrack') && await p.isVisible('#view-qui11'), 'phone: Learning panels fit and render');
  await p.screenshot({ path: OUT + '/m-learning.png' });
  // QUI-17 owner decision (5 Dec 2026): in V2 on phones the bottom bar is Decision / Forecast / Learning / More; no top tab row.
  ok((await p.$$eval('#areaNavMobile button', bs => bs.map(b => b.innerText.replace(/\s+/g, ' ').trim().split(' ').pop()).join('|'))) === 'Decision|Forecast|Learning|More'
    && !(await p.isVisible('#areaTabs')), 'phone: V2 bottom bar is Decision|Forecast|Learning|More and the top tab row is hidden');
  await p.click('#moreBtn'); await p.waitForTimeout(300);
  ok((await p.$$eval('#moreSheet [data-area]', bs => bs.length)) === 6 && await p.isVisible('#moreSheet [data-route="sentiment-v2/aur-more"]'), 'phone: V2 More sheet lists V2 · More and the 6 other areas (QUI-53 adds ETF Flows)');
  await p.click('#moreSheet [data-area="research"]'); await p.waitForTimeout(800);
  ok(p.url().endsWith('#research/experiments') && (await p.$$eval('#areaNavMobile [data-area]', bs => bs.length)) === 3, 'phone: leaving V2 restores the global bottom bar');
  // QUI-18 PR 2: on a non-primary area the More slot shows that area and is the current page; it still opens the sheet.
  ok(await p.$eval('#moreBtn', (b) => b.getAttribute('aria-current') === 'page' && /science/.test(b.textContent) && /Research/.test(b.textContent)),
    'phone: on Research the More slot shows Research and is aria-current');
  ok(await p.$eval('#areaNavMobile', (n) => getComputedStyle(n).borderRadius === '999px' && n.getBoundingClientRect().width <= 420),
    'phone: the Aurora pill bar applies outside V2');
  const vp = p.viewportSize(); await p.setViewportSize({ width: 320, height: vp.height }); await p.waitForTimeout(300);
  // Force a wide fallback font so the result does not depend on whether Inter is installed (CI has no Inter).
  await p.addStyleTag({ content: "#areaNavMobile > button > span:last-child { font-family: 'DejaVu Sans', sans-serif !important; }" });
  const cut = await p.$$eval('#areaNavMobile > button > span:last-child', (s) => s.filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent));
  ok(cut.length === 0, 'phone 320 (wide fallback font): no bottom-bar label is cut (' + (cut.join(',') || 'none') + ')');
  await p.setViewportSize(vp); await p.waitForTimeout(300);
  await p.goto(BASE + '#research/knn-forecast', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3500);
  const ov2 = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(ov2 <= 1, 'phone: no horizontal overflow on Research k-NN Forecast (' + ov2 + 'px)');
  await p.goto(BASE, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500);
  ok(p.url().endsWith('#portfolio/holdings') && (await p.$$eval('#areaNavMobile [data-area]', bs => bs.map(b => b.dataset.area).join('|'))) === 'portfolio|sentiment-v2|market', 'phone: lands on Portfolio; bar Portfolio|V2|Market + More (QUI-18 D4)');
  await p.screenshot({ path: OUT + '/m-overview.png' });
  ok(perr.length === 0, 'phone: no page errors' + (perr.length ? ': ' + perr.join(' | ') : ''));
  await browser.close();
  const mode = apiStates[0].mode;
  if (mode === 'record') console.log('recorded ' + saveApiFixtures(apiStates, FIXTURE) + ' Worker responses to ' + FIXTURE);
  if (mode === 'fixtures') {
    const missing = [...new Set([].concat(...apiStates.map(s => s.missing)))];
    ok(apiStates.reduce((n, s) => n + s.served, 0) > 0, 'Worker APIs served from the CI fixture (no production D1 reads)');
    console.log('fixture: ' + apiStates.reduce((n, s) => n + s.served, 0) + ' served, ' + missing.length + ' not recorded' + (missing.length ? ': ' + missing.slice(0, 8).join(' | ') : ''));
  }
  console.log(results.join('\n'));
  console.log(`\n${results.filter(r => r.startsWith('PASS')).length} passed, ${results.filter(r => r.startsWith('FAIL')).length} failed`);
})().catch(e => { console.error(e); process.exit(1); });
