// Browser test of the password-protected portfolio backup (audit review 2026-11-21, finding I). Synthetic data only;
// external calls are answered from fixtures. Export -> wipe the browser storage -> import with the password -> same ledger.
// Run: node tests/e2e/backup-smoke.cjs <page-url>
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.argv[2] || 'http://127.0.0.1:8765/index.html';
const res = []; const ok = (c, m) => res.push((c ? 'PASS ' : 'FAIL ') + m);
const N = Date.now();
const store = { version: 1, accounts: [{ id: 'a1', name: 'Exchange', kind: 'exchange' }], txs: [
  { id: 't1', account_id: 'a1', ts: N - 9e8, type: 'buy', asset: 'BTC', qty: 0.1, price: 60000, price_ccy: 'USD' }], importRuns: [], snapshots: [] };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 400, height: 900 }, acceptDownloads: true });
  const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
  await ctx.route('https://api.hyperliquid.xyz/**', (r) => r.fulfill({ status: 200, headers: cors, body: JSON.stringify(JSON.parse(r.request().postData() || '{}').type === 'allMids' ? { BTC: '70000' } : []) }));
  await ctx.route('https://api.frankfurter.dev/**', (r) => r.fulfill({ status: 200, headers: cors, body: '{"date":"2026-11-20","rate":1.1}' }));
  await ctx.route(/workers\.dev/, (r) => r.fulfill({ status: 404, headers: cors, body: '{"ok":false}' }));
  await ctx.addInitScript((s) => { if(!sessionStorage.getItem('seeded')){ localStorage.setItem('cpv2_portfolio_v1', s); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(store));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const answers = []; p.on('dialog', (d) => d.accept(answers.shift() ?? ''));
  await p.goto(BASE + '#portfolio/holdings'); await p.waitForTimeout(2000);
  ok(/No full backup made on this device yet/.test(await p.textContent('#pfBackupNote')), 'reminder shown when no backup exists');
  answers.push('correct horse 1', 'correct horse 1');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#pfBackupNote button')]);
  const file = await dl.path(), text = fs.readFileSync(file, 'utf8'), obj = JSON.parse(text);
  ok(obj.format === 'cpv2-encrypted-backup' && obj.cipher === 'AES-256-GCM' && !/BTC|Exchange|60000/.test(text), 'backup file is encrypted (no ledger text inside)');
  await p.waitForTimeout(300);
  ok((await p.textContent('#pfBackupNote')).trim() === '', 'reminder cleared after the backup');
  // wipe and restore
  await p.evaluate(() => { localStorage.removeItem('cpv2_portfolio_v1'); });
  await p.reload(); await p.waitForTimeout(1500);
  await p.click('#areaTabs [data-route="portfolio/transactions"]'); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelectorAll('#pf-transactions .ux-card.ux-folded > .ux-fold-btn').forEach((b) => b.click())); await p.waitForTimeout(300);
  answers.push('wrong password');
  await p.setInputFiles('#pfImportFile', { name: 'backup.protected.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await p.waitForTimeout(2500);
  ok(/wrong password/.test(await p.textContent('#pfImportMsg')), 'a wrong password restores nothing');
  answers.push('correct horse 1');
  await p.setInputFiles('#pfImportFile', { name: 'backup2.protected.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await p.waitForTimeout(2500);
  const restored = await p.evaluate(() => JSON.parse(localStorage.getItem('cpv2_portfolio_v1') || 'null'));
  ok(restored && restored.txs.length === 1 && restored.txs[0].asset === 'BTC', 'the correct password restores the ledger');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await browser.close();
  console.log(res.join('\n')); process.exit(res.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
