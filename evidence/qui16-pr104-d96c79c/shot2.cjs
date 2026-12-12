// QUI-16 PR #104 screenshots on head d96c79c. SYNTHETIC data only. Only the local server and static library/font CDNs are reached;
// every Worker call is mocked and every other request is aborted, so no production endpoint or production data is used.
const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/s/927986385754/scratchpad/shots2';
require('fs').mkdirSync(OUT, { recursive: true });
const RAW_WHY = 'SYNTHETIC. Mixed signals: chr:BTC_24h_2026-12-10T030056Z, tfm:200 forecast UP; v1h:3, v1c:1796860800000 and cat:42 suggest DOWN.';
const RAW_TECH = 'Technicals tech:BTC:4h:1796889600000, tech:BTC:1d:1796860800000 show aligned_bullish/aligned_bearish agreement.';
const cut = Date.UTC(2026, 11, 10, 11);
const sig = { signal_id: 'SYNTHETIC-demo', run_id: 'SYNTHETIC-run', horizon_hours: 24, direction: 'NO_SIGNAL', eligibility: 'NOT_ELIGIBLE',
  decision_cutoff_ts: cut, valid_from_ts: cut, valid_until_ts: cut + 864e5, would_apply: 0, reference_cap: 0, reasons: ['no_conclusion'],
  why: { status: 'completed', rationale: RAW_WHY, technical: RAW_TECH, uncertainty: 'high',
    limitations: ['v1h:3, v1c:1796860800000 and cat:42 were read at the cutoff.', 'Daily agreement: aligned_bearish. 4-hour agreement: aligned_bullish.', 'tech:BTC:4h:1796889600000 shows mixed/unavailable agreement.',
      'tech:BTC:1d:1796860800000 shows unavailable/unavailable agreement.', '6 V1 sources were not ok at the cutoff'] } };
const STATIC = /^https:\/\/(cdn\.tailwindcss\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;
const J = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
(async () => {
  const head = require('child_process').execSync('git -C /home/user/CryptoPulseV2 rev-parse HEAD').toString().trim();
  console.log('head:', head, 'run start:', new Date().toISOString(), 'fixture: SYNTHETIC object in shot2.cjs');
  if (head !== 'd96c79cee55c497b65329dfac2a7e62aeccd9649') { console.log('STOP: wrong head'); return; }
  const b = await chromium.launch(); const external = new Set(); const workerCalls = [];
  for (const [name, w, h] of [['320', 320, 1000], ['390', 390, 1000], ['desktop', 1280, 1000]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await ctx.route('**/*', (r) => {
      const u = r.request().url();
      if (u.startsWith('http://127.0.0.1:8765/') || STATIC.test(u)) return r.continue();
      if (/workers\.dev/.test(u)) workerCalls.push(new URL(u).pathname);
      if (/workers\.dev\/api\/glm\/signals/.test(u)) return r.fulfill({ status: 200, headers: J, body: JSON.stringify({ ok: true, signals: [sig] }) });
      if (/workers\.dev/.test(u)) return r.fulfill({ status: 404, headers: J, body: '{"error":"not in this test"}' });
      external.add(new URL(u).host); return r.abort();
    });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto('http://127.0.0.1:8765/index.html#sentiment-v2/aurora-forecast');
    await p.waitForFunction(() => /model/.test(document.getElementById('afEvidence').textContent) && !/Loading latest/.test(document.getElementById('afEvidence').textContent), null, { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(800);
    const el = await p.$('#afEvidence');
    const main = await p.evaluate(() => { const c = document.getElementById('afEvidence').cloneNode(true); c.querySelectorAll('details').forEach((d) => d.remove()); return c.textContent; });
    console.log(name, 'refs-in-main:', /\b(chr|tfm|gem|v1t|v1h|v1c|v1s|v1r|cat|ev|evt|tech|v2s|learn):/.test(main), 'epoch-in-main:', /\b\d{13}\b/.test(main),
      'machine-states-in-main:', /aligned_(bullish|bearish)|\w+\/\w+ agreement/.test(main),
      'labels:', ['V1 history composite reading', 'V1 server composite reading', 'V1 catalyst classification', 'aligned up', 'aligned down', 'not available'].map((s) => main.includes(s) ? 1 : 0).join(''),
      'errors:', errs.slice(0, 3).join(' | '));
    await el.screenshot({ path: `${OUT}/forecast-evidence-${name}.png` });
    await p.evaluate(() => document.querySelectorAll('#afEvidence details').forEach((d) => d.open = true));
    const open = await p.evaluate(() => document.getElementById('afEvidence').textContent);
    console.log(name, 'details-open raw IDs present:', ['v1h:3', 'v1c:1796860800000', 'cat:42', 'aligned_bullish/aligned_bearish'].every((s) => open.includes(s)));
    await el.screenshot({ path: `${OUT}/forecast-evidence-${name}-details-open.png` });
    await ctx.close();
  }
  console.log('worker calls (all mocked, none sent):', [...new Set(workerCalls)].join(', ') || 'none');
  console.log('aborted external hosts:', [...external].join(', ') || 'none');
  await b.close();
})();
