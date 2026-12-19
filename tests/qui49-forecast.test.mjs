// QUI-49 G5: research forecast tile. Payload checks, insufficient-data / unavailable states, local schedule and layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

await import('../assets/qui49-forecast.js');
const Q = globalThis.Qui49Forecast;
const fixture = JSON.parse(await readFile(new URL('../assets/qui49-live-fixture.json', import.meta.url), 'utf8'));
const js = await readFile(new URL('../assets/qui49-forecast.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const clone = () => JSON.parse(JSON.stringify(fixture));
const NOW = fixture.origin_ts + 20 * 60e3;
const ui = (o = {}) => ({ variant: 'covariates', horizon: '12h', range: '24H', show: { timesfm: true, chronos: true, cone: true }, ...o });
const data = (p = fixture) => { const r = Q.normalize(p); assert.ok(r.ok, r.error); return r.data; };
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('fixture is a labelled real live issue with all 8 runs', () => {
  assert.match(fixture._fixture, /TEST FIXTURE/);
  assert.equal(fixture.kind, 'research_live');
  assert.equal(data().records.length, 8);
});

test('every model, variant and horizon is drawn and listed', () => {
  for (const variant of ['covariates', 'univariate']) for (const horizon of ['12h', '24h']) {
    const h = Q.render(data(), ui({ variant, horizon }), NOW);
    assert.match(h, /data-q5="line-timesfm"/); assert.match(h, /data-q5="line-chronos"/); assert.match(h, /data-q5="band"/);
    assert.equal((h.match(/<tr/g) || []).length, 4);
    assert.doesNotMatch(h, /data-q5="withheld"/);
  }
});

test('end prices match the payload: Chronos median, TimesFM point', () => {
  const d = data();
  const c = Q.pick(d, 'chronos-2', 'covariates', '12h'), t = Q.pick(d, 'timesfm-2.5-200m', 'covariates', '12h');
  const h = Q.render(d, ui(), NOW);
  const usd = (v) => '$' + Math.round(v).toLocaleString('en-US');
  assert.ok(h.includes(usd(c.quantiles[3][2])), 'chronos median');
  assert.ok(h.includes(usd(t.point[3])), 'timesfm point');
  assert.ok(h.includes(`${usd(c.quantiles[3][0])} – ${usd(c.quantiles[3][4])}`), 'chronos q10-q90');
});

test('portfolio forecast is collapsed by default and the research backtest tile is hidden', () => {
  for (const horizon of ['12h', '24h']) {
    const html = Q.render(data(), ui({ horizon }), NOW);
    assert.match(html, /<details class="q5-card q5-portfolio-fold"/);
    assert.match(html, /<summary class="q5-portfolio-summary"/);
    assert.match(html, /data-q5="legend"/);
    assert.doesNotMatch(html, /data-q5="scorecard"/);
    assert.doesNotMatch(text(html), /No change|independent windows/);
  }
});

test('scorecard numbers are the accepted G4 run', () => {
  assert.equal(Q.SCORECARD.run, '50352261795');
  assert.deepEqual([Q.SCORECARD['12h'].n, Q.SCORECARD['12h'].n_eff, Q.SCORECARD['24h'].n, Q.SCORECARD['24h'].n_eff], [392, 99, 372, 48]);
  assert.equal(Q.SCORECARD['12h'].mae_final_bps.no_change, 174.7);
  assert.equal(Q.SCORECARD['24h'].mae_final_bps.no_change, 277.8);
});

test('a refused run is shown as withheld with its reason, the other model still draws', () => {
  const p = clone();
  p.records = p.records.filter((r) => !(r.model === 'chronos-2' && r.variant === 'covariates' && r.horizon_hours === 12));
  p.refusals = [{ model: 'chronos-2', variant: 'covariates', horizon_hours: 12, reason: 'insufficient_data', missing_prices: 20 }];
  const h = Q.render(data(p), ui(), NOW);
  assert.match(h, /data-q5="withheld"/); assert.match(text(h), /Withheld: not enough recent price data/);
  assert.match(h, /data-q5="line-timesfm"/); assert.doesNotMatch(h, /data-q5="line-chronos"/);
});

test('all runs refused: insufficient-data state with the next issue time, no chart', () => {
  const p = clone();
  p.refusals = p.records.map((r) => ({ model: r.model, variant: r.variant, horizon_hours: r.horizon_hours, reason: 'insufficient_data' }));
  p.records = [];
  const h = Q.render(data(p), ui(), NOW);
  assert.match(h, /data-q5="state-insufficient"/); assert.doesNotMatch(h, /<svg/);
  assert.match(text(h), /next issue is due 2026-12-18 21:05 UTC/);
  assert.doesNotMatch(h, /data-q5="scorecard"/);
});

test('stale state is shown inside the compact schedule tile, not a separate warning tile', () => {
  const h = Q.render(data(), ui(), fixture.origin_ts + 9 * 3600e3);
  assert.match(h, /<p class="q5-schedule" data-q5="schedule">/);
  assert.match(h, /data-q5="stale"/);
  assert.match(h, /Stale: more than two 3-hour cycles old/);
  assert.doesNotMatch(h, /q5-banner|Research forecast, not advice/);
  assert.match(text(h), /Issued 18\/12 19:05/);
  assert.match(text(h), /Next 19\/12 04:05/);
  assert.match(text(h), /Barcelona time/);
  assert.equal((text(h).match(/Issued/g) || []).length, 1, 'issue time shown once, not repeated in a fold');
});
test('malformed payloads are refused, malformed records are dropped', () => {
  assert.equal(Q.normalize(null).ok, false);
  assert.equal(Q.normalize({ ...clone(), payload_version: 'other' }).ok, false);
  assert.equal(Q.normalize({ ...clone(), records: 'x' }).ok, false);
  const p = clone();
  p.records[0].point = p.records[0].point.slice(1);                    // wrong length
  p.records[1].target_ts = p.records[1].target_ts.map((t) => t + 1);   // off grid
  p.records[4].quantiles[0][2] = null;                                 // non-numeric quantile
  p.history.push({ ts: p.origin_ts + 3600e3, price: 1 });              // after the origin: never shown
  const d = data(p);
  assert.equal(d.records.length, 5);
  assert.ok(d.history.every((x) => x.ts <= p.origin_ts));
});

test('chart windows expose 3 hours, 24 hours, 7 days and 30 days', () => {
  const d=data(); d.actualHistory=Array.from({length:720},(_,i)=>({ts:d.origin_ts-(720-i)*3600e3,price:45000+i})); d.actual=[{ts:d.origin_ts+3*3600e3,price:45700}];
  const h=Q.render(d,ui({range:'30D'}),NOW);
  for(const label of ['3 hours','24 h','7 days','30 days']) assert.match(h,new RegExp(label));
  assert.match(h,/data-q5="btc-trend"[^>]*stroke="#FFFFFF" stroke-width="1.5"/,'white linear BTC trend is thinner');
  assert.match(h,/<path d="M[^>]+stroke="#22D3EE" stroke-width="2.8"/,'historical BTC actual line is cyan');
  assert.match(h,/data-q5="actual-live"[^>]*stroke="#22D3EE"/,'post-origin BTC actual line is cyan');
  const n=(range)=>{const x=Q.render(d,ui({range}),NOW).match(/<path d="M[^>]+stroke="#22D3EE" stroke-width="2\.8"/);return x?x[0].length:0;};
  assert.ok(n('3H')<n('24H')&&n('24H')<n('7D')&&n('7D')<n('30D'));
});

test('BTC trend has a forward projection and the legend is collapsed by default', () => {
  const d=data(); d.actualHistory=Array.from({length:48},(_,i)=>({ts:d.origin_ts-(48-i)*3600e3,price:45000+i*5}));
  const h=Q.render(d,ui(),NOW);
  assert.match(h,/data-q5="btc-trend-projection"[^>]*stroke="#FFFFFF"[^>]*stroke-dasharray="4 4"/);
  assert.match(h,/<details class="q5-explain" data-q5="legend">\s*<summary>Legend — How to read this chart<\/summary>/);
  assert.doesNotMatch(h,/<details class="q5-explain"[^>]*open/);
});

test('normalizer accepts an embedded previous immutable issue', () => {
  const p=clone(), prev=clone(); prev.origin_ts-=3*3600e3; prev.issued_at-=3*3600e3;
  prev.records.forEach(r=>{r.origin_ts-=3*3600e3;r.target_ts=r.target_ts.map(t=>t-3*3600e3);});
  prev.history=prev.history.map(x=>({...x,ts:x.ts-3*3600e3}));
  p.previous_issue=prev;
  const d=data(p);
  assert.equal(d.vintages.length,1);
  assert.equal(d.vintages[0].origin_ts,prev.origin_ts);
  assert.match(Q.render(d,ui(),NOW),/data-q5="previous-chronos"/);
});

test('plain-language mobile legend explains market, models, vintages, uncertainty and revisions', () => {
  const h=Q.render(data(),ui(),NOW);
  for(const phrase of ['Market (real data)','Forecasts (two models)','Forecast versions','Uncertainty (ranges)','Forecast revision','Current forecast: yellow TimesFM and purple Chronos dashed lines','Previous forecast: lighter dashed model lines']) assert.ok(h.includes(phrase),phrase);
});

test('forecast evolution compares matching absolute target timestamps', () => {
  const current=data(), p=clone(); p.origin_ts-=3*3600e3; p.issued_at-=3*3600e3; p.records.forEach(r=>{r.origin_ts-=3*3600e3;r.target_ts=r.target_ts.map(t=>t-3*3600e3);r.point=r.point.map(v=>v+100);if(r.quantiles)r.quantiles=r.quantiles.map(row=>row.map(v=>v+100));}); p.history=p.history.map(x=>({...x,ts:x.ts-3*3600e3}));
  const previous=data(p); current.vintages=[previous];
  const h=Q.render(current,ui({horizon:'24h'}),NOW);
  assert.match(h,/data-q5="previous-chronos"/);
  assert.match(h,/data-q5="previous-cone-outer"/);
  assert.match(h,/data-q5="previous-cone-inner"/);
  assert.match(h,/data-q5="previous-inner-range-bar"/);
  assert.match(h,/data-q5="previous-timesfm"/);
  assert.match(h,/Forecast evolution/);
  assert.match(h,/latest shared target time/);
  assert.match(h,/<th>Previous<\/th><th>Current<\/th><th>Change<\/th>/);
});

test('validated palette is used consistently across market, models, vintages and uncertainty', () => {
  const h=Q.render(data(),ui(),NOW);
  assert.match(h,/stroke="#22D3EE" stroke-width="2\.8"/,'BTC actual uses validated cyan');
  assert.match(h,/data-q5="btc-trend"[^>]*stroke="#FFFFFF"/,'BTC trend remains white and thinner');
  assert.match(h,/data-q5="line-timesfm"[^>]*stroke="#FDE047"/,'TimesFM uses validated yellow');
  assert.match(h,/data-q5="line-chronos"[^>]*stroke="#A78BFA"/,'Chronos uses validated purple');
  assert.match(h,/data-q5="band"[^>]*fill="rgba\(168,85,247,\.16\)"/,'outer uncertainty band uses purple');
  assert.match(h,/fill="rgba\(236,72,153,\.24\)"/,'inner uncertainty band uses pink');
  assert.match(h,/Forecast revision/,'legend names the revision comparison');
});
test('legend toggles remove series', () => {
  const h = Q.render(data(), ui({ show: { timesfm: false, chronos: true, cone: false } }), NOW);
  assert.doesNotMatch(h, /data-q5="line-timesfm"/); assert.doesNotMatch(h, /data-q5="band"/); assert.match(h, /data-q5="line-chronos"/);
});

test('load: unavailable state on a network error, then data; one fetch shared by both mounts', async () => {
  const mk = () => { const el = { innerHTML: '', addEventListener() {} }; return el; };
  Q._cache.promise = null;
  const bad = mk();
  await Q.load(bad, { fetchImpl: async () => ({ ok: false, status: 404 }), force: true });
  assert.match(bad.innerHTML, /data-q5="state-unavailable"/); assert.match(bad.innerHTML, /HTTP 404/);
  const liveNow = fixture.origin_ts + 3 * 3600e3;
  let calls = 0, actualCalls = 0;
  const fetchImpl = async (url, init) => {
    if (url === Q.LIVE_URL) { calls++; assert.equal(init.credentials, 'omit'); return { ok: true, json: async () => clone() }; }
    if (url === Q.HYPERLIQUID_URL) {
      actualCalls++;
      const req = JSON.parse(init.body).req;
      assert.equal(req.coin, 'BTC'); assert.equal(req.interval, '1h'); assert.ok(req.startTime === fixture.origin_ts || req.startTime === fixture.origin_ts - 30 * 864e5);
      return { ok: true, json: async () => [
        { t: fixture.origin_ts + 3600e3, c: '46510' },
        { t: fixture.origin_ts + 7200e3, c: '46420' },
        { t: req.endTime + 3600e3, c: '99999' }
      ] };
    }
    throw new Error('unexpected URL ' + url);
  };
  const a = mk(), b = mk();
  await Q.load(a, { fetchImpl, force: true, now: liveNow });
  await Q.load(b, { fetchImpl, now: liveNow });
  assert.equal(calls, 1);
  assert.equal(actualCalls, 2, 'one live candle request plus one 30-day historical BTC request are shared by both mounts');
  assert.match(a.innerHTML, /<svg/);
  assert.match(a.innerHTML, /data-q5="actual-live"/, 'actual BTC continues beyond the forecast origin');
  assert.equal((a.innerHTML.match(/data-q5="actual-live"/g) || []).length, 1);
  assert.equal(a.innerHTML, b.innerHTML);
});

test('wiring: Forecast order, Holdings chart before collapsible coins, local-time schedule', () => {
  assert.ok(html.indexOf('id="afChart"') < html.indexOf('id="q49Forecast"') && html.indexOf('id="q49Forecast"') < html.indexOf('id="afScoreboard"'));
  assert.ok(html.indexOf('id="pfQ49"') < html.indexOf('id="pfCoinsSec"'), 'BTC forecast appears before Your coins');
  assert.match(html, /<details class="pfa-coins-fold" id="pfCoinsDetails" open><summary class="pfa-coins-summary"><span><strong>Your coins<\/strong><small id="pfCoinsSub"><\/small><\/span>/, 'Your coins is one collapsible tile');
  assert.match(html, /k = 'cp\.pf\.coinsOpen'[^]*localStorage\.getItem\(k\)/, 'Your coins remembers being collapsed');
  assert.doesNotMatch(html, /pfQ49Details|BTC: research forecast/);
  assert.match(js, /BTC forecast · new model feeding/);
  assert.match(js, /timeZone: 'Europe\/Madrid'/);
  assert.match(js, /Issued <b>/);
  assert.match(html, /<h3 id="pfPosTitle" class="sr-only">Your coins<\/h3>/, 'Your coins heading not repeated under its own fold');
  assert.match(html, /<script src="assets\/qui49-forecast\.js"><\/script>/);
  assert.equal(Q.LIVE_URL, 'https://raw.githubusercontent.com/quiquandon-oss/PulseWorkerV2/refs/heads/research-data/qui49-live/qui49_live/latest.json');
  assert.doesNotMatch(js, /localStorage|sessionStorage|Authorization|token/i);
});

// ---- Portfolio visual review (19 Dec): regressions for the defects found on the phone
const css = await readFile(new URL('../assets/qui49-forecast.css', import.meta.url), 'utf8');

test('one title and one time zone: no second heading, chart label in Barcelona time', () => {
  const h = Q.render(data(), ui(), NOW);
  assert.equal((h.match(/BTC forecast · new model feeding/g) || []).length, 1);
  assert.doesNotMatch(h, /Forecast comparison/);
  assert.match(h, /forecast made 18\/12 19:05/);
  assert.doesNotMatch(h, / UTC</);
});

test('the summary shows the latest live BTC price when it is known', () => {
  const d = data(); d.current_price = 47123.4;
  assert.match(text(Q.render(d, ui(), NOW)), /BTC \$47,123/);
  assert.match(text(Q.render(data(), ui(), NOW)), /latest price unavailable/);
});

test('tapping a control re-renders without collapsing the open card or legend', async () => {
  globalThis.document = undefined;
  const opened = new Set(['portfolio-fold', 'legend']);
  const el = { innerHTML: '', listeners: {}, addEventListener(t, f) { this.listeners[t] = f; },
    querySelectorAll(sel) { const ids = [...this.innerHTML.matchAll(/<details[^>]*data-q5="([^"]+)"/g)].map((x) => x[1]);
      const list = ids.map((id) => ({ dataset: { q5: id }, open: false, set _o(v) {} }));
      if (sel.includes('[open]')) return ids.filter((id) => opened.has(id)).map((id) => ({ dataset: { q5: id } }));
      this.last = list; return list; } };
  Q._cache.promise = null;
  await Q.load(el, { fetchImpl: async (u) => u === Q.LIVE_URL ? { ok: true, json: async () => clone() } : { ok: false, status: 404 }, force: true, now: NOW });
  const btn = { dataset: { q5: 'horizon', v: '12h' } };
  el.listeners.click({ target: { closest: () => btn } });
  assert.deepEqual(el.last.filter((x) => x.open).map((x) => x.dataset.q5).sort(), ['legend', 'portfolio-fold']);
});

test('no mid-page padding under the tile; evolution table has no forced width', () => {
  assert.doesNotMatch(css, /\.q5-root\{padding-bottom/);
  assert.doesNotMatch(css, /padding-bottom:calc\(1[13]6px/);
  assert.doesNotMatch(css, /q5-evolution \.q5-table\{min-width/);
});

test('the extended trend stays inside the plot', () => {
  const h = Q.render(data(), ui({ range: '7D' }), NOW);
  const m = h.match(/data-q5="btc-trend-projection" d="M([\d.-]+),([\d.-]+)L([\d.-]+),([\d.-]+)"/);
  assert.ok(m, 'projection drawn');
  for (const y of [m[2], m[4]]) assert.ok(+y >= 0 && +y <= 230, 'y inside the 230 px viewBox: ' + y);
});
