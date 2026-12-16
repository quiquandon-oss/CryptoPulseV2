// Browser test of the Portfolio flows with synthetic data only. External calls are answered from fixtures:
// Hyperliquid prices, Frankfurter EUR/USD and the two V1 routes the page may call (GET /txs-backup on the import
// click, POST /gemini-outlook on the Narrative click), so no real Gemini quota is used and nothing reaches V1.
// Run: node tests/e2e/stage7-portfolio-smoke.cjs <page-url>
const { chromium, devices } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8765/index.html';
const res = []; const ok = (c, m) => res.push((c ? 'PASS ' : 'FAIL ') + m);
const v1Calls = [];
async function mock(ctx){
  await ctx.route('https://api.hyperliquid.xyz/**', (r) => r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify({ BTC: '70000', ETH: '3000', SOL: '100' }) }));
  await ctx.route('https://api.frankfurter.dev/**', (r) => r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify({ date: '2026-11-20', base: 'EUR', quote: 'USD', rate: 1.1 }) }));
  await ctx.route('https://sentiment-ff75.quiquandon.workers.dev/**', (r) => {
    const q = r.request(), u = new URL(q.url()); v1Calls.push(q.method() + ' ' + u.pathname);
    const h = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Content-Type': 'application/json' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    if (q.method() === 'GET' && u.pathname === '/txs-backup') return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ ok: true, found: true, ts: 1, n_txs: 2, txs: [
      { date: '2026-03-01', asset: 'SOL', acct: 'SyntheticV1', type: 'buy', qty: 2, price: 90, ccy: 'USD' }, { date: '2026-03-02', asset: 'ETH', acct: 'SyntheticV1', type: 'buy', qty: 0.5, price: 1800, ccy: 'EUR' }] }) });
    if (q.method() === 'POST' && u.pathname === '/gemini-outlook') { const b = JSON.parse(q.postData() || '{}');
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ analysis: 'FIXTURE NARRATIVE for ' + (b.portfolio || []).map((p) => p.sym + ' ' + p.weight + '%').join(', '), narrativeScores: {}, ts: Date.now() }) }); }
    if (q.method() === 'GET' && u.pathname === '/foufi-latest') return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ latest: [] }) });
    return r.fulfill({ status: 404, headers: h, body: '{}' });
  });
}
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await mock(ctx);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(BASE + '#portfolio'); await p.waitForTimeout(2500);
  ok(p.url().endsWith('#portfolio/holdings'), 'Portfolio opens on Holdings');
  ok((await p.$$eval('#areaTabs [role=tab]', (b) => b.map((x) => x.textContent.trim()).join('|'))) === 'Holdings|Capital|Planning', 'Portfolio tabs: Holdings | Capital | Planning');
  ok(/Your portfolio is empty/.test(await p.textContent('#pfHoldEmpty')) && (await p.textContent('#pfCoins')).trim() === '' && (await p.textContent('#pfKpis')).trim() === '', 'empty state, nothing invented');
  await p.click('#areaTabs [data-route="portfolio/capital"]'); await p.waitForTimeout(400);
  ok(p.url().endsWith('#portfolio/capital') && !(await p.evaluate(() => document.getElementById('pf-transactions').classList.contains('hidden'))), 'the Capital tab shows the ledger panel');
  ok(await p.evaluate(() => document.getElementById('pfAccDetails').open), 'Capital with no account: the Accounts section is open (first step)');
  for (const [n, k] of [['Exchange', 'exchange'], ['Wallet', 'wallet']]) { await p.fill('#pfAccName', n); await p.selectOption('#pfAccKind', k); await p.click('#pfAccAdd'); await p.waitForTimeout(150); }
  ok((await p.textContent('#pfAccountsList')).includes('Wallet'), 'two accounts added');
  // QUI-18 PR 5b: the existing add form opens as a sheet ("+ Add"); same fields and the same pfSubmitTx
  const tx = async (o) => { if (await p.evaluate(() => document.getElementById('pfAddSheet').classList.contains('hidden'))) { await p.click('.pfc-segrow .pfc-add'); await p.waitForTimeout(150); }
    await p.selectOption('#pfTxAccount', { label: o.acct }); await p.selectOption('#pfTxType', o.type); await p.fill('#pfTxDate', o.date); await p.fill('#pfTxAsset', o.asset); await p.fill('#pfTxQty', String(o.qty));
    if (o.price !== undefined) { await p.fill('#pfTxPrice', String(o.price)); await p.selectOption('#pfTxPriceCcy', o.ccy || 'USD'); }
    if (o.fee !== undefined) { await p.fill('#pfTxFee', String(o.fee)); await p.fill('#pfTxFeeCcy', o.feeCcy || 'USD'); }
    await p.click('#pfTxAdd'); await p.waitForTimeout(200); return (await p.textContent('#pfTxMsg')).trim(); };
  ok(/SAVED/.test(await tx({ acct: 'Exchange', type: 'deposit', date: '2026-01-01T00:00', asset: 'USD', qty: 10000 })), 'deposit saved');
  ok(/SAVED/.test(await tx({ acct: 'Exchange', type: 'buy', date: '2026-01-02T00:00', asset: 'BTC', qty: 0.1, price: 50000, fee: 10 })), 'buy with fee saved');
  ok(/NOT SAVED.*quantity/.test(await tx({ acct: 'Exchange', type: 'buy', date: '2026-01-03T00:00', asset: 'BTC', qty: 0, price: 1 })), 'invalid row rejected with a reason');
  ok(/SAVED/.test(await tx({ acct: 'Exchange', type: 'buy', date: '2026-01-04T00:00', asset: 'ETH', qty: 1, price: 999 })), 'mistaken buy saved');
  await p.click('#pfAddSheet .pfa-btn2'); await p.waitForTimeout(100);   // Done closes the sheet
  ok(await p.evaluate(() => document.getElementById('pfAddSheet').classList.contains('hidden')), 'Done closes the Add sheet');
  await p.click('#pfTrDetails > summary'); await p.waitForTimeout(100);
  await p.selectOption('#pfTrFrom', { label: 'Exchange' }); await p.selectOption('#pfTrTo', { label: 'Wallet' }); await p.fill('#pfTrAsset', 'BTC'); await p.fill('#pfTrSent', '0.05'); await p.fill('#pfTrRecv', '0.0499'); await p.fill('#pfTrDate', '2026-01-05T00:00'); await p.click('#pfTrAdd'); await p.waitForTimeout(200);
  ok(/matched pair/.test(await p.textContent('#pfTrMsg')), 'transfer recorded as a matched pair');
  // QUI-18 PR 5b: All · date order lists every row, newest first
  await p.click('[data-cap-view="all"]'); await p.waitForTimeout(200);
  const allTypes = await p.$$eval('[aria-labelledby="pfCapAll"] [data-tx] summary span:nth-child(2) .pfa-chip:first-child', (cs) => cs.map((c) => c.textContent.trim()));
  ok(/^Transfer (out|in)\|Transfer (in|out)\|Buy\|Buy\|Deposit$/.test(allTypes.join('|')) && allTypes[0] !== allTypes[1], 'All view: every row incl. cash and both transfer legs, newest first: ' + allTypes.join('|'));
  // reverse the mistaken ETH buy (the row with $999)
  const rowIdx = await p.$$eval('[aria-labelledby="pfCapAll"] [data-tx]', (rs) => rs.findIndex((r) => r.textContent.includes('$999')));
  await (await p.$$('[aria-labelledby="pfCapAll"] [data-tx]'))[rowIdx].$eval('[data-rev]', (b) => b.click()); await p.waitForTimeout(250);
  ok(/Reversed/.test(await p.textContent('#pfLedger')) && /Reversal/.test(await p.textContent('#pfLedger')), 'reversal row added; original kept and marked');
  const rv = await p.evaluate(() => { const r = [...document.querySelectorAll('[aria-labelledby="pfCapAll"] [data-tx]')]; const orig = r.find((x) => x.textContent.includes('$999'));
    return { rows: r.length, revBtn: !!orig.querySelector('[data-rev]'), marked: orig.classList.contains('rev'), reversal: r.some((x) => /Reverses the buy of ETH/.test(x.textContent)) }; });
  ok(rv.rows === 6 && !rv.revBtn && rv.marked && rv.reversal, 'reversed row: marked, no second Reverse; reversal row visible and explained ' + JSON.stringify(rv));
  // ChatGPT ba6fe0a5: in All, each ledger row appears exactly once in the whole ledger area (no extra Cash card)
  const once = await p.evaluate(() => { const ids = pfLoad().txs.map((t) => t.id), shown = [...document.querySelectorAll('#pfLedger [data-tx]')].map((r) => r.dataset.tx);
    const cnt = (id) => shown.filter((x) => x === id).length;
    return { ledger: ids.length, shown: shown.length, bad: ids.filter((id) => cnt(id) !== 1), extra: shown.filter((x) => !ids.includes(x)), types: [...new Set(pfLoad().txs.map((t) => t.type))].sort().join(','), cash: !!document.querySelector('#pfLedger [aria-labelledby="pfCapCash"]') }; });
  ok(once.shown === once.ledger && !once.bad.length && !once.extra.length && !once.cash && /deposit/.test(once.types) && /reversal/.test(once.types), 'All view: every ledger ID exactly once, cash and reversals included, no Cash card ' + JSON.stringify(once));
  await p.click('[data-cap-view="coin"]'); await p.waitForTimeout(200);
  const eth = await p.evaluate(() => { const c = document.querySelector('[data-cap-asset="ETH"]'); return c ? c.querySelector('[data-cap-buys]').textContent.trim() : ''; });
  ok(eth === '0 buys', 'By coin: the reversed ETH buy is not counted (' + eth + ')');
  await p.click('[data-cap-toggle="ETH"]'); await p.waitForTimeout(150);
  ok((await p.$$eval('[data-cap-asset="ETH"] [data-tx]', (r) => r.length)) === 2, 'the ETH card lists the buy and its reversal');
  // CSV import (with one duplicate of the deposit and one bad row)
  const csv = path.join(os.tmpdir(), 'pf-import.csv');
  fs.writeFileSync(csv, 'date,account,type,asset,qty,price,price_ccy,fee,fee_ccy,fx_to_usd,transfer_id,note\n2026-01-01T00:00:00Z,Exchange,deposit,USD,10000,,,,,,,dup\n2026-01-06,Wallet,reward,BTC,0.001,65000,USD,,,,,staking\n2026-01-07,Exchange,sell,BTC,-1,1,USD,,,,,bad\n');
  await p.setInputFiles('#pfImportFile', csv); await p.waitForTimeout(500);
  const im = (await p.textContent('#pfImportMsg')).replace(/\s+/g, ' ');
  ok(/1 added · 1 duplicate skipped · 1 rejected/.test(im), 'CSV import: added / duplicate / rejected reported: ' + im.slice(0, 120));
  // V1 import (fixture)
  // UX layer: the entry forms fold to their titles; the ledger stays open
  // QUI-18 PR 5b (mockup 2): imports on top and open; the rest of import/export, accounts and transfers collapsed
  ok(await p.evaluate(() => !document.querySelector('[aria-labelledby="pfIoTitle"]').classList.contains('ux-folded') && !!document.getElementById('pfIoMore')), 'capital: the import card is never folded; the other actions sit under "More import and export"');
  await p.evaluate(() => document.querySelectorAll('#pf-transactions .ux-card.ux-folded > .ux-fold-btn').forEach((b) => b.click())); await p.waitForTimeout(200);
  await p.click('#pfIoMore > summary'); await p.waitForTimeout(100);   // QUI-18 PR 5b: V1 imports, exports and ECB rates sit under "More import and export"
  await p.click('#pfImportV1'); await p.waitForTimeout(600);
  ok(/2 added/.test(await p.textContent('#pfImportMsg')), 'V1 backup imported (2 synthetic rows)');
  // Historical FX from the real ECB API (not mocked): importing the V1 EUR buy triggers recovery automatically.
  // No manual click: the Holdings/Capital ledger detects missing historical FX and fetches the ECB range once.
  await p.waitForFunction(() => !/Fetching ECB/.test(document.getElementById('pfFxMsg').textContent), null, { timeout: 75000 }).catch(() => {});
  const fxm = (await p.textContent('#pfFxMsg')).replace(/\s+/g, ' ');
  ok(/ECB rates stored: \d+ business days/.test(fxm), 'real ECB reference rates fetched and stored: ' + fxm.slice(0, 110));
  // export CSV
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#pfExportCsv')]);
  const out = fs.readFileSync(await dl.path(), 'utf8');
  ok(out.split('\n')[0].startsWith('date,account,type,asset,qty') && out.includes('transfer_out') && out.includes('reversal'), 'CSV export contains the full ledger incl. transfers and reversal');
  // holdings
  await p.click('#areaTabs [data-route="portfolio/holdings"]'); await p.waitForTimeout(800);
  const pos = (await p.textContent('#pfCoins')).replace(/\s+/g, ' ');
  const btcRow = (await p.textContent('#pfCoins [data-asset="BTC"]')).replace(/\s+/g, ' ');
  ok(/Quantity 0\.1009/.test(btcRow), 'BTC consolidated qty 0.1 − 0.0001 network fee + 0.001 reward = 0.1009: ' + btcRow.slice(0, 80));
  const ethRow = (await p.textContent('#pfCoins [data-asset="ETH"]')).replace(/\s+/g, ' ');
  const ethCost = /\$1,500\.00/.test(ethRow) && /Quantity 0\.5\b/.test(ethRow) && /Avg cost \$([\d,.]+)/.exec(ethRow);
  ok(ethCost && !/FX missing/.test(pos), 'V1 EUR buy now costed in USD with the ECB rate of 2026-03-02 (avg $' + (ethCost && ethCost[1]) + ')');
  ok(/1 with the ECB reference rate/.test(await p.textContent('#pfPriceNote')) && /1 with your own rate|0 with your own rate/.test(await p.textContent('#pfPriceNote')), 'FX provenance counted (own / ECB / missing)');
  ok(!/999/.test(pos), 'reversed buy not counted');
  ok(!/FX MISSING/.test(await p.textContent('#pfIssues')), 'no FX issue left once ECB rates are stored');
  ok((await p.$eval('#pfValuePresets [aria-pressed="true"]', (b) => b.textContent.trim())) === 'All', 'value chart presets default All (owner exception to OD-08, 2026-11-20)');
  ok(await p.$('#pfValueChartFsBtn') && !(await p.$('#pfAllocChart')), 'the value chart has full screen; no allocation chart (QUI-18 PR 5a: share is in each coin row)');
  // OD-17: secondary tiles start folded; open them before interacting
  await p.evaluate(() => document.querySelectorAll('#pf-holdings .ux-card.ux-folded > .ux-fold-btn').forEach((b) => b.click())); await p.waitForTimeout(300);
  await p.click('#pfValueChartFsBtn'); await p.waitForTimeout(250); ok((await p.getAttribute('#pfValueChartFsBtn', 'aria-pressed')) === 'true', 'value chart full screen'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.screenshot({ path: (process.env.SMOKE_OUT || os.tmpdir()) + '/pf-holdings.png', fullPage: true });
  // planning
  await p.click('#areaTabs [data-route="portfolio/planning"]'); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelectorAll('#pf-planning .ux-card.ux-folded > .ux-fold-btn').forEach((b) => b.click())); await p.waitForTimeout(300);
  // QUI-18 PR 5b: coin pills (the select stays, synced), amount, the result card
  await p.click('[data-dry-coin="BTC"]'); await p.fill('#pfDryAmount', '1000'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => document.getElementById('pfDryAsset').value) === 'BTC', 'coin pill selects the planner asset');
  ok(/Average cost/.test(await p.textContent('#pfDryOut')) && /^\+\d+\.\d\d%$/.test((await p.textContent('[data-dry-shift]')).trim()), 'dry powder planner computes the new average (' + (await p.textContent('[data-dry-shift]')).trim() + ')');
  const dry = await p.evaluate(() => { const pos = pfCompute(pfLoad(), _pf.prices, _pf.fxNow).positions.find((x) => x.asset === 'BTC'), r = pfDryPowder(pos, 1000, pos.price);
    return [document.querySelector('[data-be-after]').textContent.trim(), pfBeMoveText((r.newAvg / pos.price - 1) * 100)]; });
  ok(dry[0] === dry[1], 'break-even move after = (r.newAvg / price − 1) × 100, same text as "Move needed" (' + dry.join(' = ') + ')');
  const sc = await p.$$eval('#pfScenarios [data-sc]', (b) => b.map((x) => x.dataset.sc).join(','));
  ok(sc === '-50,-25,0,25,50,100', 'scenarios: exactly −50, −25, 0, +25, +50, +100 (' + sc + ')');
  const scv = await p.evaluate(() => { const m = pfCompute(pfLoad(), _pf.prices, _pf.fxNow), r = pfScenario(m.positions, 25); return [document.querySelector('[data-sc="25"]').getAttribute('title'), pfMoney(r.valueUsd), r.pnlUsd === null ? 'unknown' : pfMoney(r.pnlUsd)]; });
  ok(scv[0].includes(scv[1]) && scv[0].includes(scv[2]), 'scenario bar carries pfScenario\'s exact value and P&L: ' + scv[0]);
  await p.waitForTimeout(1500);
  const be = (await p.textContent('#pfBeProb')).replace(/\s+/g, ' ');
  ok(/6M.*9M.*1Y.*2Y.*5Y/.test(be) && /BTC → \$/.test(be) && /\d+%/.test(be), 'break-even probability table (V1 model) rendered: ' + be.slice(0, 90));
  ok(/ETH\s*→ \$/.test(be), 'ETH break-even probability available once its cost is known in USD');
  ok((await p.$$eval('#pfBreakEven [data-be-asset]', (r) => r.length)) >= 1 && /6M.*9M.*1Y.*2Y.*5Y/.test(await p.textContent('#pfBreakEven')), 'break-even per coin with the five V1 horizons');
  await p.click('#pfNarrDetails > summary'); await p.waitForTimeout(100);
  await p.click('#pfNarrativeBtn'); await p.waitForTimeout(600);
  const nar = await p.textContent('#pfNarrativeOut');
  ok(/FIXTURE NARRATIVE for BTC/.test(nar) && /Gemini \(gemini-3\.6-flash\) via V1/.test(nar), 'narrative via V1 rendered and labelled');
  await p.screenshot({ path: (process.env.SMOKE_OUT || os.tmpdir()) + '/pf-planning.png', fullPage: true });
  // persistence
  await p.reload(); await p.waitForTimeout(1500);
  ok(/BTC/.test(await p.textContent('#pfDryAsset')), 'ledger persists across reload (browser storage)');
  ok(JSON.stringify(v1Calls.filter((c) => !c.startsWith('OPTIONS') && c !== 'GET /foufi-latest')) === JSON.stringify(['GET /txs-backup', 'POST /gemini-outlook']), 'V1 called exactly twice, both on clicks: ' + v1Calls.join(', '));
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  // ChatGPT ba6fe0a5: a withdrawal and its reversal also appear exactly once in All (no extra Cash card)
  const wr = await p.evaluate(() => { const dep = pfLoad().txs.find((t) => t.type === 'deposit');
    const e1 = pfAppend({ type: 'withdrawal', account_id: dep.account_id, asset: dep.asset, qty: 1, ts: Date.now() - 1000 });
    const w = pfLoad().txs.find((t) => t.type === 'withdrawal'); const e2 = w ? pfAppend({ type: 'reversal', reverses_id: w.id, ts: Date.now(), note: 'reversal' }) : ['no withdrawal'];
    _pf.capView = 'all'; goRoute('portfolio/capital'); return e1.concat(e2); });
  await p.waitForTimeout(200);
  const once2 = await p.evaluate(() => { const ids = pfLoad().txs.map((t) => t.id), shown = [...document.querySelectorAll('#pfLedger [data-tx]')].map((r) => r.dataset.tx);
    return { ledger: ids.length, shown: shown.length, bad: ids.filter((id) => shown.filter((x) => x === id).length !== 1), types: [...new Set(pfLoad().txs.map((t) => t.type))].sort().join(','), cash: !!document.querySelector('#pfLedger [aria-labelledby="pfCapCash"]') }; });
  ok(!wr.length && once2.shown === once2.ledger && !once2.bad.length && !once2.cash && /deposit/.test(once2.types) && /withdrawal/.test(once2.types) && /reversal/.test(once2.types), 'All view with a withdrawal and its reversal: every ledger ID exactly once ' + JSON.stringify({ wr, ...once2 }));
  // phone layout
  const ph = await browser.newContext({ ...devices['iPhone 13'] }); await mock(ph);
  const q = await ph.newPage(); await q.goto(BASE + '#portfolio/transactions'); await q.waitForTimeout(1500);
  ok(q.url().endsWith('#portfolio/capital') && !(await q.evaluate(() => document.getElementById('pf-transactions').classList.contains('hidden'))), 'cold load of the old #portfolio/transactions link opens Capital');
  ok(await q.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, 'phone: no horizontal overflow on Capital');
  // QUI-18 PR 5b: aliases on refresh and on in-app navigation (hash change)
  await q.reload(); await q.waitForTimeout(1200);
  ok(q.url().endsWith('#portfolio/capital'), 'refresh keeps #portfolio/capital');
  await q.evaluate(() => { location.hash = '#portfolio/projection'; }); await q.waitForTimeout(1500);
  ok(q.url().endsWith('#portfolio/holdings') && await q.evaluate(() => document.getElementById('pfProjectionDetails').open && !document.getElementById('pf-holdings').classList.contains('hidden')), 'in-app #portfolio/projection: Holdings with Projection details open');
  await q.evaluate(() => { location.hash = '#portfolio/transactions'; }); await q.waitForTimeout(800);
  ok(q.url().endsWith('#portfolio/capital') && !(await q.evaluate(() => document.getElementById('pf-transactions').classList.contains('hidden'))), 'in-app #portfolio/transactions: Capital');
  await browser.close();
  console.log(res.join('\n')); console.log(`\n${res.filter((r) => r.startsWith('PASS')).length} passed, ${res.filter((r) => r.startsWith('FAIL')).length} failed`);
})().catch((e) => { console.error(e); process.exit(1); });
