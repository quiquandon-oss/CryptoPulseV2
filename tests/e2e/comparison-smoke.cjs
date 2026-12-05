// Browser test of the Comparison dashboard (contracts §7, PulseWorkerV2 cmp-v1-v2-1; sections A-F).
//   default : /api/comparison/v1-v2* is answered from tests/fixtures/comparison-*-btc24-2026-11-20.json (real production data) for BTC.
//             Scenario "btc-only": ETH and LINK answer HTTP 400 {error:'unsupported asset (supported: BTC)'} like production before the
//             multi-asset deploy. Scenario "all-assets": ETH, LINK (and BTC 12 h) are served from MOCKED copies of the fixture records
//             (asset renamed, timestamps shifted, repeated to 130 rows so "show more" is exercised). Mock data is test-only.
//   LIVE=1  : uses whatever the production Worker serves (ETH/LINK show "not available yet" until deployed).
// Run: [LIVE=1] [SMOKE_OUT=dir] node tests/e2e/comparison-smoke.cjs <page-url>   (serve the repo root: python3 -m http.server 8765)
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8765/index.html';
const OUT = process.env.SMOKE_OUT || '/tmp/claude-0/shots';
fs.mkdirSync(OUT, { recursive: true });
const SUM = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'comparison-summary-btc24-2026-11-20.json'), 'utf8'));
const REC = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'comparison-records-btc24-2026-11-20.json'), 'utf8'));
const res = []; const ok = (c, m) => res.push((c ? 'PASS ' : 'FAIL ') + m);
const pct = (v) => (v * 100).toFixed(1) + '%';
const WEEK = 7 * 86400000;
function mockRecords(asset, horizon, n) {
  const out = [];
  for (let k = 0; out.length < n; k++) for (const r of REC.records) {
    if (out.length >= n) break;
    const sh = k * WEEK + (asset === 'ETH' ? 3600000 : asset === 'LINK' ? 7200000 : 0);
    const c = JSON.parse(JSON.stringify(r)); c.asset = asset; c.horizon_hours = horizon; c.decision_ts -= sh; c.target_ts -= sh;
    if (asset !== 'BTC') { c.v2_final.glm_applied = false; c.v2_final.reason = 'glm_out_of_scope'; c.v2_final.adjustment = 0; }
    if (c.outcome.resolved_ts) c.outcome.resolved_ts -= sh; out.push(c);
  }
  return out;
}
const json = (r, status, body) => r.fulfill({ status, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
async function mockRoutes(ctx, scenario, seen) {
  // Hermetic: every other backend / market call gets a fixed "not available" answer, so CI (which has network) renders
  // exactly what a sandbox without network renders. Without this, live responses re-render parts of the page during
  // the asset clicks in CI. Routes registered later take precedence, so the comparison fixtures below still win.
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Content-Type': 'application/json' };
  await ctx.route(/^https:\/\/(pulseworker-v2[^/]*\.workers\.dev|sentiment-ff75\.quiquandon\.workers\.dev|api\.hyperliquid\.xyz|api\.frankfurter\.dev)\//, (r) => r.fulfill({ status: 404, headers: cors, body: '{"ok":false,"error":"fixture: not mocked in this test"}' }));
  await ctx.route(/\/api\/comparison\/v1-v2/, (r) => {
    const u = new URL(r.request().url()); seen.push(u.pathname + u.search);
    const asset = u.searchParams.get('asset'), h = Number(u.searchParams.get('horizon'));
    if (asset !== 'BTC' && scenario === 'btc-only') return json(r, 400, { ok: false, error: 'unsupported asset (supported: BTC)' });
    if (u.pathname.endsWith('/summary')) return json(r, 200, { ...SUM, asset, horizon_hours: h });
    const lim = Number(u.searchParams.get('limit') || 200);
    const recs = scenario === 'all-assets' ? mockRecords(asset, h, 130) : (h === 24 ? REC.records : []);
    return json(r, 200, { ...REC, asset, horizon_hours: h, records: recs.slice(0, lim), count: Math.min(lim, recs.length) });
  });
}
async function pickAsset(p, k){
  const sel = `#cmpAssets button[data-k="${k}"]`;
  await p.locator(sel).scrollIntoViewIfNeeded();
  const hit = await p.$eval(sel, (b) => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === b || b.contains(e) ? 'self' : (e ? e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 60) : 'none'); });
  await p.locator(sel).click();
  return hit;
}
const text = async (p, sel) => (await p.textContent(sel)).replace(/\s+/g, ' ');
const rows = (p) => p.$$eval('#cmpTable tbody tr', (t) => t.map((x) => x.children[0].textContent.trim()));
async function common(p, name, errs) {
  ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, `${name}: no horizontal page overflow`);
  ok(errs.length === 0, `${name}: no page errors ${errs.join(' | ')}`);
}
(async () => {
  const browser = await chromium.launch();
  // 1) btc-only: production behaviour before ETH / LINK are deployed
  for (const [name, opts] of [['desktop', { viewport: { width: 1280, height: 900 } }], ['phone', { ...devices['iPhone 13'] }]]) {
    const scenarios = process.env.LIVE ? ['live'] : ['btc-only', 'all-assets'];
    for (const scenario of scenarios) {
      const tag = `${name}/${scenario}`;
      const ctx = await browser.newContext(opts); const seen = [];
      if (!process.env.LIVE) await mockRoutes(ctx, scenario, seen);
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
      await p.goto(BASE + '#research/comparison');
      await p.evaluate(() => { const orig = window.loadComparisonIfNeeded; window.__cmpCalls = []; document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); window.__cmpCalls.push('click ' + (b ? (b.dataset.k || b.textContent.trim().slice(0, 12)) : e.target.tagName) + ' trusted=' + e.isTrusted + ' x=' + e.clientX + ' y=' + e.clientY + ' t=' + (Date.now() % 100000)); }, true); window.loadComparisonIfNeeded = function(f){ window.__cmpCalls.push('asset=' + _cmp.asset + ' t=' + (Date.now() % 100000)); return orig(f); }; });
      await p.waitForSelector('#cmpExec .font-mono-data, #cmpExec .rounded-full, #cmpExec span', { timeout: 15000 }); await p.waitForTimeout(1500);
      // controls
      ok((await p.$$eval('#cmpPresets button', (b) => b.map((x) => x.textContent.trim()).join('|'))) === '24H|7D|1M|All', `${tag}: windows 24H|7D|1M|All`);
      ok((await p.$eval('#cmpPresets [aria-pressed="true"]', (b) => b.textContent.trim())) === 'All', `${tag}: window defaults to All`);
      ok((await p.$$eval('#cmpAssets button', (b) => b.map((x) => x.textContent.trim()).join('|'))) === 'All|BTC|ETH|LINK', `${tag}: assets All|BTC|ETH|LINK`);
      ok((await p.$eval('#cmpAssets [aria-pressed="true"]', (b) => b.textContent.trim())) === 'All', `${tag}: asset defaults to All`);
      ok((await p.$$eval('#cmpHorizons button', (b) => b.map((x) => x.textContent.trim()).join('|'))) === '12 h|24 h', `${tag}: horizons 12 h|24 h`);
      ok(!/^Loading/.test(await text(p, '#cmpHeadline')), `${tag}: headline resolved`);
      // all six sections resolved (no indefinite spinner)
      for (const id of ['cmpExec', 'cmpTrendState', 'cmpAgreeState', 'cmpDState', 'cmpGlm', 'cmpTable', 'cmpSummary']) ok(!/^Loading…$/.test(await text(p, '#' + id)), `${tag}: ${id} resolved`);
      const exec = await text(p, '#cmpExec'), head = await text(p, '#cmpHeadline');
      if (!process.env.LIVE) {
        const s = SUM.summary;
        if (scenario === 'btc-only') {
          ok(exec.includes(pct(s.accuracy.v1.rate)) && exec.includes(pct(s.accuracy.v2_final.rate)), `${tag}: A shows the backend V1 / V2 accuracy`);
          ok(/Forecast \(/.test(exec) && /95% CI/.test(exec) && new RegExp('n=' + s.accuracy.v1.n).test(exec), `${tag}: A shows baseline, CI and n`);
        } else ok(/V1 sentiment/.test(exec) && /Forecast \+ GLM/.test(exec) && /Forecast \(/.test(exec) && /95% CI \d/.test(exec) && /n=\d+/.test(exec), `${tag}: A shows pooled V1 / V2 / baseline with CI and n`);
        ok(/Resolved comparable predictions/.test(exec) && /V1 coverage \/ missing/.test(exec) && /Agreement \/ disagreement/.test(exec), `${tag}: A coverage, missing, agreement`);
        ok(/V1 higher/.test(exec) && /\+?-?\d+(\.\d)? pp/.test(exec), `${tag}: difference shown because the backend claim supports it (${s.claim})`);
        ok(/^BTC\s*V1 BETTER/.test(head) && /No: V1 was right more often/.test(head), `${tag}: headline follows the backend claim (verdict chip per coin, full wording under "How this is decided")`);
        // QUI-18 PR 4 (D2): hit-rate graph with the backend 95% interval, values exactly as the summary gives them.
        const g = await p.$$eval('[data-cmp-graph] [data-cmp-ci]', (rs) => rs.map((r) => ({ id: r.dataset.cmpCi, txt: r.textContent.replace(/\s+/g, ' ').trim(),
          pt: r.querySelector('.cmp-ci-pt').style.left, lo: r.querySelector('.cmp-ci-range') ? r.querySelector('.cmp-ci-range').style.left : null,
          w: r.querySelector('.cmp-ci-track').getBoundingClientRect().width, col: getComputedStyle(r.querySelector('.cmp-ci-pt')).backgroundColor })));
        const want = (a) => (a.rate * 100).toFixed(2) + '%';
        const btc = (k) => g.find((x) => x.id === 'BTC-' + k) || {};
        const sv = s.accuracy.v1, sf = s.accuracy.v2_final;
        ok(btc('v1').pt === want(sv) && btc('v1').lo === (sv.ci95[0] * 100).toFixed(2) + '%' && btc('v1').txt.includes('n=' + sv.n) && btc('v1').txt.includes(pct(sv.ci95[0])),
          `${tag}: graph V1 point, interval and n equal the backend summary (${btc('v1').txt})`);
        ok(btc('v2f').pt === want(sf) && btc('v2f').txt.includes('Forecast + GLM') && btc('v2f').txt.includes('n=' + sf.n), `${tag}: graph Forecast + GLM point and n equal the backend summary`);
        ok(btc('v1').col === 'rgb(245, 158, 11)' && btc('v2f').col === 'rgb(96, 165, 250)', `${tag}: V1 amber, Forecast + GLM blue (mockup 1)`);
        ok(g.every((x) => x.w > 60), `${tag}: every graph track has a usable width (min ${Math.min(...g.map((x) => Math.round(x.w)))} px)`);
        const gt = await text(p, '[data-cmp-graph]');
        ok(/50%/.test(gt) && /visual reference only/.test(gt), `${tag}: graph has a legend, a 50% reference and says it is not a test`);
        if (scenario === 'btc-only') ok(g.length === 2 && /ETH\s*NOT AVAILABLE YET/.test(gt) && /LINK\s*NOT AVAILABLE YET/.test(gt), `${tag}: assets the backend does not serve are shown as not available, with no point`);
        else ok(g.length === 6, `${tag}: one V1 and one Forecast + GLM row per asset (${g.length})`);
        ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, `${tag}: no horizontal page overflow with the graph`);
        if (name === 'phone') {
          // ChatGPT e9e45d14: all three selectors measured at 320 px and 390 px; fails below 44 px.
          const vp = p.viewportSize();
          for (const w of [320, 390]) {
            await p.setViewportSize({ width: w, height: vp.height }); await p.waitForTimeout(300);
            const hs = await p.$$eval('#cmpAssets button, #cmpHorizons button, #cmpPresets button', (bs) => bs.map((x) => Math.round(x.getBoundingClientRect().height)));
            const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
            ok(hs.length === 10 && Math.min(...hs) >= 44 && ov <= 1, `${tag} ${w}px: Asset / Horizon / Window selectors are 44 px touch targets (min ${Math.min(...hs)} px), no overflow`);
            // ChatGPT 1e306db9: at the true end of the page the last visible content (graph, tables and the opened
            // collapsed sections included) ends above the fixed bottom bar and is not covered.
            for (const open of [false, true]) {
              await p.evaluate((open) => { for (const d of document.querySelectorAll('#view-comparison details, #v1Details')) d.open = open; }, open); await p.waitForTimeout(400);
              await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(300);
              const end = await p.evaluate(() => {
                const nav = document.getElementById('areaNavMobile').getBoundingClientRect().top;
                const vis = [...document.querySelectorAll('#view-comparison *, #view-sentiment-v1 *')].filter((x) => x.checkVisibility() && x.getBoundingClientRect().height > 0);
                const last = vis.reduce((a, x) => (x.getBoundingClientRect().bottom > a.getBoundingClientRect().bottom ? x : a));
                const r = last.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.bottom - 2);
                return { bottom: Math.round(r.bottom), nav: Math.round(nav), covered: !!t && !(last === t || last.contains(t) || t.contains(last)),
                  atEnd: Math.abs(scrollY + innerHeight - document.documentElement.scrollHeight) <= 2, ov: document.documentElement.scrollWidth - innerWidth };
              });
              ok(end.atEnd && end.bottom <= end.nav && !end.covered && end.ov <= 1,
                `${tag} ${w}px${open ? ' (collapsed sections open)' : ''}: page end clears the bottom bar (last content ${end.bottom} px, bar ${end.nav} px), not covered, no overflow`);
            }
            await p.evaluate(() => { for (const d of document.querySelectorAll('#view-comparison details, #v1Details')) d.open = false; window.scrollTo(0, 0); });
          }
          await p.setViewportSize(vp); await p.waitForTimeout(300);
        }
      }
      ok(/proposed/i.test(await text(p, '#view-comparison')) && /market-wide/.test(await text(p, '#view-comparison')), `${tag}: V1 proposed 45/55 and market-wide stated`);
      // charts
      const ch = await p.evaluate(() => ['cmpTrendChart', 'cmpAgreeChart', 'cmpAssetChart', 'cmpHorizonChart'].map((id) => { const c = Chart.getChart(id); return c ? c.data.datasets.length : 0; }));
      ok(ch.every((n) => n > 0), `${tag}: four charts created (${ch})`);
      ok(await p.$$eval('.chart-fs-btn', (b) => b.length) >= 4, `${tag}: fullscreen buttons on charts`);
      const trend = await p.evaluate(() => { const c = Chart.getChart('cmpTrendChart'); return { labels: c.data.labels.length, hasPending: c.data.datasets.some((d) => /Pending/.test(d.label)), n: c.data.datasets[0].$n }; });
      ok(trend.labels > 0 && trend.hasPending && trend.n.length === trend.labels, `${tag}: B weekly buckets with n and a pending series (${trend.labels} weeks)`);
      ok(/Opposite-direction/.test(await text(p, '#cmpOpposite')) && /V1 right/.test(await text(p, '#cmpOpposite')), `${tag}: C who-was-right table`);
      ok(/GLM applies to BTC 24 h only/.test(await text(p, '#cmpGlm')) && /Calls changed by GLM/.test(await text(p, '#cmpGlm')), `${tag}: E GLM block`);
      ok(await p.$eval('#cmpSecE button[onclick]', (b) => /goRoute\('sentiment-v2\/evidence'\)/.test(b.getAttribute('onclick'))), `${tag}: E links to the GLM evidence page`);
      ok(await p.$eval('#view-comparison details', (d) => !d.open), `${tag}: Sentiment levels collapsed`);
      const avail = await text(p, '#cmpAvail');
      const tb = await rows(p);
      if (scenario === 'btc-only') {
        ok(/ETH/.test(avail) && /LINK/.test(avail) && /NOT AVAILABLE YET/.test(avail), `${tag}: D lists ETH and LINK as not available yet`);
        ok(/ETH · NOT AVAILABLE YET/.test(head) && /LINK · NOT AVAILABLE YET/.test(head), `${tag}: unavailable chips next to the answer`);
        ok(tb.length > 0 && tb.every((a) => a === 'BTC'), `${tag}: table only has BTC rows (${tb.length})`);
        ok(await p.evaluate(() => Chart.getChart('cmpAssetChart').data.labels.join()) === 'BTC', `${tag}: asset chart draws BTC only, nothing invented`);
        const hitEth = await pickAsset(p, 'ETH');
        // wait for the ETH state itself, not a fixed delay (CI runners are slower than local)
        await p.waitForFunction(() => /NOT AVAILABLE YET/.test(document.querySelector('#cmpExec')?.textContent || '') && document.querySelectorAll('#cmpTable tbody tr').length === 0 && /not available/i.test(document.querySelector('#cmpGlm')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
        const e = (await text(p, '#cmpExec')) + (await text(p, '#cmpTable')) + (await text(p, '#cmpTrendState'));
        ok(/NOT AVAILABLE YET/.test(e) && !/\d+\.\d%/.test(await text(p, '#cmpExec')) && (await rows(p)).length === 0, `${tag}: ETH alone shows an explicit not-available state, no figures` + (/NOT AVAILABLE YET/.test(e) && (await rows(p)).length === 0 ? '' : ` [hit=${hitEth} calls=${JSON.stringify(await p.evaluate(() => window.__cmpCalls))} state=${JSON.stringify(await p.evaluate(() => ({ asset: _cmp.asset, seq: _cmp.seq, pressed: [...document.querySelectorAll('#cmpAssets button')].map((b) => b.dataset.k + ':' + b.getAttribute('aria-pressed')).join(','), view: activeView, hash: location.hash })))} seen=${seen.slice(-4).join(' ; ')}] [exec=${(await text(p, '#cmpExec')).slice(0, 80)} | rows=${(await rows(p)).length} | trend=${(await text(p, '#cmpTrendState')).slice(0, 80)}]`));
        ok(/not available yet/i.test(await text(p, '#cmpHeadline')) || /NOT AVAILABLE YET/.test(await text(p, '#cmpHeadline')), `${tag}: ETH headline says not available`);
        ok(/not available yet|NOT AVAILABLE/i.test(await text(p, '#cmpGlm')), `${tag}: ETH GLM block is a state, not an error` + ` [glm=${(await text(p, '#cmpGlm')).slice(0, 160)}]`);
        await p.click('#cmpAssets button:has-text("BTC")'); await p.waitForTimeout(1200);
        ok((await rows(p)).length > 0 && (await rows(p)).every((a) => a === 'BTC'), `${tag}: switching back to BTC restores the table`);
      } else if (scenario === 'all-assets') {
        ok(!/NOT AVAILABLE YET/.test(await text(p, '#cmpHeadline')), `${tag}: no unavailable chips when all assets are served`);
        ok(tb.length === 100, `${tag}: table shows the newest 100 (${tb.length})`);
        // UX layer: secondary sections start folded, nothing is lost, and unfolding draws the charts at full size
        ok(await p.evaluate(() => document.getElementById('cmpSecF').classList.contains('ux-folded') && !document.getElementById('cmpSecA').classList.contains('ux-folded')), `${tag}: details folded, executive section open`);
        ok(await p.isVisible('#cmpFTitle'), `${tag}: a folded section still shows its title`);
        await p.evaluate(() => document.querySelectorAll('#view-comparison .ux-card.ux-folded > .ux-fold-btn').forEach((b) => b.click())); await p.waitForTimeout(600);
        ok(await p.evaluate(() => [...document.querySelectorAll('#view-comparison canvas')].every((c) => c.offsetHeight > 0)), `${tag}: every chart has a size after unfolding`);
        ok(await p.evaluate(() => [...document.querySelectorAll('#cmpTable tbody tr')].filter((r) => r.offsetParent).length) === 5, `${tag}: decisions ledger shows its first 5 rows`);
        ok(/Show all 100 rows/.test(await text(p, '#view-comparison .ux-rows-btn:not(.hidden)')), `${tag}: "Show all 100 rows" offered`);
        ok(/Each side-by-side call and the result · 100 rows/.test(await text(p, '#view-comparison .ux-cap')) || (await p.$$eval('#view-comparison .ux-cap', (c) => c.map((x) => x.textContent))).some((x) => /Each side-by-side call and the result · 100 rows/.test(x)), `${tag}: ledger has a one-line caption with its row count`);
        await p.click('#view-comparison .ux-rows-btn:not(.hidden) >> nth=-1'); await p.waitForTimeout(300);
        ok(await p.evaluate(() => [...document.querySelectorAll('#cmpTable tbody tr')].filter((r) => r.offsetParent).length) === 100, `${tag}: "Show all" reveals every row`);
        await p.click('#cmpMore'); await p.waitForTimeout(300);
        ok(await p.evaluate(() => [...document.querySelectorAll('#cmpTable tbody tr')].filter((r) => r.offsetParent).length) === 200, `${tag}: an expanded ledger stays expanded when more rows load`);
        ok((await rows(p)).length === 200, `${tag}: show more adds 100 rows (${(await rows(p)).length})`);
        ok(await p.evaluate(() => Chart.getChart('cmpAssetChart').data.labels.join()) === 'BTC,ETH,LINK', `${tag}: asset chart has BTC, ETH, LINK`);
        ok(/pooled|Pools/.test(await text(p, '#cmpExec')), `${tag}: All pools records and says the claim is per asset`);
        const hitLink = await pickAsset(p, 'LINK');
        await p.waitForFunction(() => { const r = [...document.querySelectorAll('#cmpTable tbody tr')].map((x) => x.children[0].textContent.trim()); return r.length === 100 && r.every((a) => a === 'LINK'); }, null, { timeout: 10000 }).catch(() => {});
        const l = await rows(p);
        ok(l.length === 100 && l.every((a) => a === 'LINK'), `${tag}: table filter LINK shows only LINK rows (${l.length})` + (l.length === 100 && l.every((a) => a === 'LINK') ? '' : ` [first=${l.slice(0, 3).join(',')} distinct=${[...new Set(l)].join(',')} hit=${hitLink} calls=${JSON.stringify(await p.evaluate(() => window.__cmpCalls))} state=${JSON.stringify(await p.evaluate(() => ({ asset: _cmp.asset, seq: _cmp.seq, view: activeView, hash: location.hash })))} seen=${seen.slice(-3).join(' ; ')}]`));
        ok(/not in scope|only/i.test(await text(p, '#cmpGlm')), `${tag}: GLM says out of scope for LINK`);
        // regression (CI 2026-11-21): one tap delivered as two click events at the same point must keep the choice
        const dbl = await p.evaluate(() => { const b = document.querySelector('#cmpAssets button[data-k="ETH"]'), r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
          b.click(); const same = document.querySelector('#cmpAssets button[data-k="ETH"]') === b; const again = document.elementFromPoint(x, y); if(again) again.click();
          return { asset: _cmp.asset, same, second: again && again.closest('button') ? again.closest('button').dataset.k : null }; });
        ok(dbl.same && dbl.asset === 'ETH' && dbl.second === 'ETH', `${tag}: a tap does not replace the button under the pointer, and a duplicated tap keeps the choice (${JSON.stringify(dbl)})`);
        await p.click('#cmpAssets button:has-text("All")'); await p.waitForTimeout(1200);
        await p.click('#cmpHorizons button:has-text("12 h")'); await p.waitForTimeout(1200);
        ok(seen.some((q) => /horizon=12/.test(q)) && (await rows(p)).length > 0, `${tag}: horizon drives the API and the table`);
        ok(/GLM is evaluated on BTC 24 h only|not in scope/i.test(await text(p, '#cmpGlm')), `${tag}: GLM scope message at 12 h`);
        await p.click('#cmpHorizons button:has-text("24 h")'); await p.waitForTimeout(800);
        await p.click('#cmpPresets button:has-text("7D")'); await p.waitForTimeout(1200);
        ok(seen.some((q) => /period=7d/.test(q)), `${tag}: window drives the API period`);
        await p.click('#cmpPresets button:has-text("All")'); await p.waitForTimeout(800);
      } else {
        ok(true, `${tag}: live page rendered (ETH/LINK state depends on the deployed Worker)`);
      }
      await common(p, tag, errs);
      if (scenario === (process.env.LIVE ? 'live' : 'all-assets')) await p.screenshot({ path: `${OUT}/cmp-dash-${name}${process.env.LIVE ? '-live' : ''}.png`, fullPage: true });
      await ctx.close();
    }
  }
  // 2) error state: every comparison request fails with HTTP 500; the page must say so and not spin or throw
  if (!process.env.LIVE) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/\/api\/comparison\/v1-v2/, (r) => json(r, 500, { ok: false, error: 'boom' }));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE + '#research/comparison'); await p.waitForTimeout(4000);
    ok(/UNAVAILABLE/.test(await text(p, '#cmpExec')) && !/Loading…$/.test(await text(p, '#cmpTable')), 'error: 500 shows an explicit error state');
    ok((await p.$$('[data-cmp-graph] [data-cmp-ci]')).length === 0 && /UNAVAILABLE/.test(await text(p, '#cmpHeadline')), 'error: the graph draws no point and says the data is unavailable');
    await common(p, 'error', errs); await ctx.close();
  }
  await browser.close();
  console.log(res.join('\n')); const f = res.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${res.filter((r) => r.startsWith('PASS')).length} passed, ${f} failed`); if (f) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
