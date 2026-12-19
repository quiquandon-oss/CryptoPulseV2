// QUI-49 G5: research forecast tile. TimesFM 2.5 and Chronos-2, with evidence (covariates) and price only, 12 h and
// 24 h, issued every 3 hours by PulseWorkerV2 .github/workflows/qui49-live.yml (research-data/qui49-live), plus the
// accepted G4 backtest card. Layout accepted by the owner on QUI-49 (18 Dec 2026, mockup at 390x844).
// Display only: nothing here feeds the app's own forecast, predictions, selection or weights.
// Wording rules (QUI-45): a price at each stored step, no probability percentages, comparisons against "no change".
(function (root) {
  'use strict';
  const LIVE_URL = 'https://raw.githubusercontent.com/quiquandon-oss/PulseWorkerV2/refs/heads/research-data/qui49-live/qui49_live/latest.json';
  const FIXTURE_URL = 'assets/qui49-live-fixture.json';
  const PAYLOAD_VERSION = 'qui49-live-1';
  const STEP_MS = 3 * 3600e3;
  const STALE_MS = 6.5 * 3600e3;      // two issues missed
  const REFRESH_MS = 10 * 60e3;
  const HYPERLIQUID_URL = 'https://api.hyperliquid.xyz/info';
  const ISSUE_BASE = 'https://raw.githubusercontent.com/quiquandon-oss/PulseWorkerV2/refs/heads/research-data/qui49-live/qui49_live/issues/';

  // Accepted G4 matched scorecard (PulseWorkerV2 run 50352261795, scorecard qui49-scorecard-1 at 52762a6),
  // provisional research result. Final-step mean absolute log error in basis points.
  const SCORECARD = {
    run: '50352261795',
    '12h': { n: 392, n_eff: 99, inferential: true,
      mae_final_bps: { no_change: 174.7, 'chronos-2/univariate': 190.2, 'timesfm-2.5-200m/covariates': 192.9, 'chronos-2/covariates': 194.4, 'timesfm-2.5-200m/univariate': 198.7 },
      coverage80: { 'chronos-2/univariate': 282, 'chronos-2/covariates': 292 } },
    '24h': { n: 372, n_eff: 48, inferential: false,
      mae_final_bps: { no_change: 277.8, 'chronos-2/univariate': 317.9, 'chronos-2/covariates': 323.1, 'timesfm-2.5-200m/univariate': 323.5, 'timesfm-2.5-200m/covariates': 327.7 },
      coverage80: null },
  };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = (v) => '$' + Math.round(v).toLocaleString('en-US');
  const sgnUsd = (v) => (v >= 0 ? '+' : '−') + '$' + Math.abs(Math.round(v)).toLocaleString('en-US');
  const fmtTs = (ts) => new Date(ts).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  const fmtLocalTs = (ts) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ts)).replace(',', '');
  const dayTs = (ts) => { const d = new Date(ts); return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }) + ' ' + d.toISOString().slice(11, 16); };
  const ago = (ms) => ms < 3600e3 ? Math.max(1, Math.round(ms / 60e3)) + ' min' : (ms / 3600e3).toFixed(ms < 36e6 ? 1 : 0) + ' h';
  const MODELS = { 'timesfm-2.5-200m': { name: 'TimesFM 2.5', color: '#FDE047' }, 'chronos-2': { name: 'Chronos-2', color: '#A78BFA' } };
  const VARIANT = { covariates: 'with evidence', univariate: 'price only' };
  const HOURS = { '12h': 12, '24h': 24 };
  const RANGE_MS = { '3H': 3 * 3600e3, '24H': 24 * 3600e3, '7D': 7 * 864e5, '30D': 30 * 864e5 };
  const REASON = { insufficient_data: 'not enough recent price data', insufficient_context: 'not enough history', no_anchor_price: 'no BTC price at the forecast time', no_covariate_in_window: 'no evidence data in the window' };
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

  // ---- payload checks: anything malformed becomes an "unavailable" state, never a half-drawn chart
  function normalize(p) {
    if (!p || typeof p !== 'object') return { ok: false, error: 'empty response' };
    if (p.payload_version !== PAYLOAD_VERSION) return { ok: false, error: 'unknown payload version' };
    if (!isNum(p.origin_ts) || !Array.isArray(p.records) || !Array.isArray(p.history)) return { ok: false, error: 'missing fields' };
    const history = p.history.filter((h) => h && isNum(h.ts) && isNum(h.price) && h.ts <= p.origin_ts).sort((a, b) => a.ts - b.ts);
    const records = [];
    for (const r of p.records) {
      if (!r || !MODELS[r.model] || !VARIANT[r.variant] || !Array.isArray(r.target_ts) || !Array.isArray(r.point)) continue;
      const n = r.target_ts.length;
      if (!n || r.point.length !== n || !r.point.every(isNum) || r.origin_ts !== p.origin_ts) continue;
      if (r.target_ts.some((t, i) => t !== p.origin_ts + (i + 1) * STEP_MS)) continue;
      let quantiles = null, levels = null;
      if (r.model === 'chronos-2') {
        if (!Array.isArray(r.quantiles) || r.quantiles.length !== n || !Array.isArray(r.quantile_levels)) continue;
        if (!r.quantiles.every((s) => Array.isArray(s) && s.length === r.quantile_levels.length && s.every(isNum))) continue;
        quantiles = r.quantiles; levels = r.quantile_levels;
      }
      records.push({ model: r.model, variant: r.variant, hours: n * 3, target_ts: r.target_ts, point: r.point, quantiles, levels });
    }
    const refusals = (Array.isArray(p.refusals) ? p.refusals : []).filter((x) => x && MODELS[x.model] && VARIANT[x.variant]);
    const price = isNum(p.price_at_origin) ? p.price_at_origin : null;
    const previous = p.previous_issue ? normalizeVintage(p.previous_issue) : null;
    return { ok: true, data: { origin_ts: p.origin_ts, issued_at: isNum(p.issued_at) ? p.issued_at : p.origin_ts, price_at_origin: price, history, actual: [], records, refusals, code_sha: String(p.code_sha || '').slice(0, 7), vintages: previous ? [previous] : [] } };
  }

  function pick(d, model, variant, horizon) { return d.records.find((r) => r.model === model && r.variant === variant && r.hours === HOURS[horizon]) || null; }
  function pickVintage(v, model, variant, horizon) { return v ? pick(v, model, variant, horizon) : null; }
  function normalizeVintage(p) { const n=normalize(p); return n.ok ? n.data : null; }
  async function fetchPreviousVintages(fetchImpl, current, force) {
    const found=[]; for(let back=1; back<=8; back++) { const ts=current.origin_ts-back*STEP_MS; try { const r=await fetchImpl(ISSUE_BASE+ts+'.json',{cache:'no-store',credentials:'omit'}); if(!r.ok) continue; const d=normalizeVintage(await r.json()); if(d && d.origin_ts===ts) { found.push(d); if(found.length>=1) break; } } catch(_) {} }
    return found;
  }
  function refusal(d, model, variant, horizon) { return d.refusals.find((x) => x.model === model && x.variant === variant && x.horizon_hours === HOURS[horizon]) || null; }
  function q(rec, level, step) { if (!rec || !rec.levels) return null; const i = rec.levels.findIndex((l) => Math.abs(l - level) < 1e-9); return i < 0 ? null : rec.quantiles[step][i]; }
  function endOf(rec) { const n = rec.target_ts.length - 1; return rec.model === 'chronos-2' && q(rec, 0.5, n) != null ? q(rec, 0.5, n) : rec.point[n]; }

  function status(d, now) {
    const age = now - d.origin_ts;
    return { age, stale: age > STALE_MS, next: d.origin_ts + Math.ceil(Math.max(age, 1) / STEP_MS) * STEP_MS };
  }

  // ---- chart (inline SVG, 360 x 230 viewBox)
  function chart(d, ui) {
    const W = 360, H = 230, padL = 6, padR = 58, padT = 12, padB = 22;
    const cron = ui.show.chronos || ui.show.cone ? pick(d, 'chronos-2', ui.variant, ui.horizon) : null;
    const tfm = ui.show.timesfm ? pick(d, 'timesfm-2.5-200m', ui.variant, ui.horizon) : null;
    const any = pick(d, 'chronos-2', ui.variant, ui.horizon) || pick(d, 'timesfm-2.5-200m', ui.variant, ui.horizon);
    const hist = (Array.isArray(d.actualHistory) && d.actualHistory.length >= 2 ? d.actualHistory : d.history).filter((h) => h.ts <= d.origin_ts && h.ts >= d.origin_ts - RANGE_MS[ui.range]).sort((a,b)=>a.ts-b.ts);
    const actual = (Array.isArray(d.actual) ? d.actual : []).filter((h) => h && isNum(h.ts) && isNum(h.price) && h.ts > d.origin_ts).sort((a, b) => a.ts - b.ts);
    if (!any || d.price_at_origin == null || hist.length < 2) return '';
    const endTs = any.target_ts[any.target_ts.length - 1];
    const t0 = hist[0].ts, t1 = Math.max(endTs, actual.length ? actual[actual.length - 1].ts : endTs), steps = any.target_ts.length;
    const ys = hist.map((h) => h.price).concat([d.price_at_origin], actual.map((h) => h.price));
    if (cron && ui.show.cone) for (let i = 0; i < steps; i++) ys.push(q(cron, 0.1, i), q(cron, 0.9, i));
    if (cron && ui.show.chronos) ys.push(...cron.point);
    if (tfm) ys.push(...tfm.point);
    const priorForScale=d.vintages&&d.vintages[0];
    if(priorForScale) for(const model of ['chronos-2','timesfm-2.5-200m']) { const r=pick(priorForScale,model,ui.variant,ui.horizon); if(r){ys.push(...r.point);if(r.model==='chronos-2'&&r.quantiles)for(const row of r.quantiles)ys.push(...row);} }
    { const tp = hist.map((h) => [h.ts, h.price]).concat([[d.origin_ts, d.price_at_origin]]);
      if (tp.length >= 2) { const n = tp.length, mx = tp.reduce((a, p) => a + p[0], 0) / n, my = tp.reduce((a, p) => a + p[1], 0) / n; let nu = 0, de = 0; for (const p of tp) { nu += (p[0] - mx) * (p[1] - my); de += (p[0] - mx) ** 2; } if (de) { const m = nu / de; ys.push(my + m * (endTs - mx)); } } }
    let y0 = Math.min(...ys.filter(isNum)), y1 = Math.max(...ys.filter(isNum)); const pad = (y1 - y0) * 0.08 || 50; y0 -= pad; y1 += pad;
    const X = (t) => padL + (t - t0) / (t1 - t0) * (W - padL - padR), Y = (v) => padT + (y1 - v) / (y1 - y0) * (H - padT - padB);
    const xs = [d.origin_ts, ...any.target_ts];
    const band = (lo, hi) => 'M' + xs.map((t, i) => `${X(t).toFixed(1)},${Y(i ? q(cron, hi, i - 1) : d.price_at_origin).toFixed(1)}`).join('L') + 'L' +
      xs.slice().reverse().map((t, j) => { const i = xs.length - 1 - j; return `${X(t).toFixed(1)},${Y(i ? q(cron, lo, i - 1) : d.price_at_origin).toFixed(1)}`; }).join('L') + 'Z';
    const line = (pts) => 'M' + pts.map(([t, v]) => `${X(t).toFixed(1)},${Y(v).toFixed(1)}`).join('L');
    const trend = (pts) => { if (pts.length < 2) return null; const n=pts.length, mx=pts.reduce((a,p)=>a+p[0],0)/n, my=pts.reduce((a,p)=>a+p[1],0)/n; let num=0,den=0; for(const p of pts){num+=(p[0]-mx)*(p[1]-my);den+=(p[0]-mx)**2;} if(!den) return null; const m=num/den,b=my-m*mx; return [[pts[0][0],m*pts[0][0]+b],[pts[pts.length-1][0],m*pts[pts.length-1][0]+b]]; };
    function previousRanges(rec) {
      if (!rec || !rec.levels) return '';
      const polygon = (lo, hi) => line([[prev.origin_ts, prev.price_at_origin], ...rec.target_ts.map((t, i) => [t, q(rec, hi, i)])]) +
        'L' + rec.target_ts.slice().reverse().map((t, j) => X(t).toFixed(1) + ',' + Y(q(rec, lo, rec.target_ts.length - 1 - j)).toFixed(1)).join('L') + 'Z';
      const bars = rec.target_ts.map((t, i) =>
        '<line data-q5="previous-range-bar" x1="' + X(t).toFixed(1) + '" x2="' + X(t).toFixed(1) +
        '" y1="' + Y(q(rec, .9, i)).toFixed(1) + '" y2="' + Y(q(rec, .1, i)).toFixed(1) +
        '" stroke="#94A3B8" stroke-width="5" opacity=".55"/>' +
        '<line data-q5="previous-inner-range-bar" x1="' + X(t).toFixed(1) + '" x2="' + X(t).toFixed(1) +
        '" y1="' + Y(q(rec, .75, i)).toFixed(1) + '" y2="' + Y(q(rec, .25, i)).toFixed(1) +
        '" stroke="#CBD5E1" stroke-width="3"/>').join('');
      return '<path data-q5="previous-cone-outer" d="' + polygon(.1, .9) + '" fill="rgba(148,163,184,.08)" stroke="none"/>' +
        '<path data-q5="previous-cone-inner" d="' + polygon(.25, .75) + '" fill="rgba(203,213,225,.10)" stroke="none"/>' + bars;
    }
    const from = [d.origin_ts, d.price_at_origin];
    const trendFit = trend(hist.map((h) => [h.ts, h.price]).concat([from]));
    const trendProjection = trendFit ? [[d.origin_ts, trendFit[1][1] + (d.origin_ts - trendFit[1][0]) * (trendFit[1][1] - trendFit[0][1]) / (trendFit[1][0] - trendFit[0][0])], [endTs, trendFit[1][1] + (endTs - trendFit[1][0]) * (trendFit[1][1] - trendFit[0][1]) / (trendFit[1][0] - trendFit[0][0])]] : null;
    const cEnd = cron && ui.show.chronos ? endOf(cron) : null, tEnd = tfm ? endOf(tfm) : null;
    const ends = [cEnd, tEnd].filter(isNum);
    const ticks = [y0 + (y1 - y0) * 0.15, (y0 + y1) / 2, y1 - (y1 - y0) * 0.15].filter((v) => ends.every((e) => Math.abs(Y(v) - Y(e)) > 14));
    const sep = cEnd != null && tEnd != null && Math.abs(Y(cEnd) - Y(tEnd)) < 12 ? (Y(cEnd) < Y(tEnd) ? [-5, 6] : [6, -5]) : [3, 3];
    const endLbl = (v, c, dy) => `<text x="${W - padR + 4}" y="${(Y(v) + dy).toFixed(1)}" fill="${c}" font-size="10" font-weight="600">${usd(v)}</text>`;
    const cHasBand = cron && ui.show.cone && q(cron, 0.1, 0) != null;
    const prev = d.vintages && d.vintages[0];
    const prevChronos = pickVintage(prev,'chronos-2',ui.variant,ui.horizon), prevTimesfm = pickVintage(prev,'timesfm-2.5-200m',ui.variant,ui.horizon);
    const prevPath = (rec, level) => rec ? line([[prev.origin_ts,prev.price_at_origin],...rec.target_ts.map((t,i)=>[t,level===null?rec.point[i]:(q(rec,level,i)??rec.point[i])])]) : '';
    return `<svg viewBox="0 0 ${W} ${H}" class="q5-chart" role="img" aria-label="BTC price history and research forecasts to ${esc(fmtTs(endTs))}">
      ${ticks.map((v) => `<line x1="${padL}" x2="${W - padR}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="rgba(255,255,255,.07)"/><text x="${W - padR + 4}" y="${(Y(v) + 3).toFixed(1)}" fill="#6B7194" font-size="9">${usd(v)}</text>`).join('')}
      <line x1="${X(d.origin_ts).toFixed(1)}" x2="${X(d.origin_ts).toFixed(1)}" y1="${padT}" y2="${H - padB}" stroke="#9399B8" stroke-dasharray="2 3"/>
      <text x="${(X(d.origin_ts) - 3).toFixed(1)}" y="${H - 8}" fill="#9399B8" font-size="9" text-anchor="end">forecast made ${esc(fmtLocalTs(d.origin_ts))}</text>
      ${cHasBand ? `<path data-q5="band" d="${band(0.1, 0.9)}" fill="rgba(168,85,247,.16)"/><path d="${band(0.25, 0.75)}" fill="rgba(236,72,153,.24)"/>${cron.target_ts.map((t,i)=>`<line data-q5="current-range-bar" x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="${Y(q(cron,.9,i)).toFixed(1)}" y2="${Y(q(cron,.1,i)).toFixed(1)}" stroke="#A855F7" stroke-width="6" opacity=".60"/><line x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="${Y(q(cron,.75,i)).toFixed(1)}" y2="${Y(q(cron,.25,i)).toFixed(1)}" stroke="#EC4899" stroke-width="3"/>`).join('')}` : ''}
            ${previousRanges(prevChronos)}
      <path d="${line(hist.map((h) => [h.ts, h.price]).concat([[d.origin_ts,d.price_at_origin]]))}" fill="none" stroke="#22D3EE" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      ${trendFit ? `<path data-q5="btc-trend" d="${line([ [hist[0].ts, trendFit[0][1]], [d.origin_ts, trendFit[1][1] + (d.origin_ts - trendFit[1][0]) * (trendFit[1][1] - trendFit[0][1]) / (trendFit[1][0] - trendFit[0][0])] ])}" fill="none" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" paint-order="stroke" /><path data-q5="btc-trend-projection" d="${line(trendProjection)}" fill="none" stroke="#FFFFFF" stroke-width="1.5" stroke-dasharray="4 4" opacity=".8" />` : ''}
      ${prevChronos && ui.show.chronos ? `<path data-q5="previous-chronos" d="${prevPath(prevChronos,.5)}" fill="none" stroke="#C4B5FD" stroke-width="2" stroke-dasharray="3 4" opacity=".55"/>` : ''}
      ${prevTimesfm && ui.show.timesfm ? `<path data-q5="previous-timesfm" d="${prevPath(prevTimesfm,null)}" fill="none" stroke="#FDE68A" stroke-width="2" stroke-dasharray="1 4" opacity=".55"/>` : ''}
      ${cron && ui.show.chronos ? `<path data-q5="line-chronos" d="${line([from, ...cron.target_ts.map((t, i) => [t, q(cron, 0.5, i) ?? cron.point[i]])])}" fill="none" stroke="#A78BFA" stroke-width="2" stroke-dasharray="7 3"/>` : ''}
      ${tfm ? `<path data-q5="line-timesfm" d="${line([from, ...tfm.target_ts.map((t, i) => [t, tfm.point[i]])])}" fill="none" stroke="#FDE047" stroke-width="2" stroke-dasharray="2 3"/>` : ''}
      ${actual.length ? `<path data-q5="actual-live" d="${line([[d.origin_ts, d.price_at_origin], ...actual.map((h) => [h.ts, h.price])])}" fill="none" stroke="#22D3EE" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
      ${cEnd != null ? endLbl(cEnd, '#C4B5FD', sep[0]) : ''}${tEnd != null ? endLbl(tEnd, '#FDE047', sep[1]) : ''}
      <circle cx="${X(d.origin_ts).toFixed(1)}" cy="${Y(d.price_at_origin).toFixed(1)}" r="3.5" fill="#22D3EE"/>
    </svg>`;
  }

  function endTable(d, ui) {
    const rows = [];
    let tgt = null;
    for (const model of ['timesfm-2.5-200m', 'chronos-2']) for (const variant of ['covariates', 'univariate']) {
      const r = pick(d, model, variant, ui.horizon);
      const label = `<td><span class="q5-dot" style="background:${MODELS[model].color}"></span>${esc(MODELS[model].name)}<br><span class="q5-muted">${esc(VARIANT[variant])}</span></td>`;
      if (!r) {
        const why = refusal(d, model, variant, ui.horizon);
        rows.push(`<tr class="${variant === ui.variant ? 'q5-on' : ''}" data-q5="withheld">${label}<td class="q5-muted" colspan="2">Withheld: ${esc(why ? (REASON[why.reason] || why.reason) : 'not in this issue')}</td></tr>`);
        continue;
      }
      tgt = r.target_ts[r.target_ts.length - 1];
      const n = r.target_ts.length - 1, end = endOf(r);
      const range = r.model === 'chronos-2' && q(r, 0.1, n) != null ? `${usd(q(r, 0.1, n))} – ${usd(q(r, 0.9, n))}` : 'no range (point model)';
      rows.push(`<tr class="${variant === ui.variant ? 'q5-on' : ''}">${label}<td>${usd(end)}<br><span class="q5-muted">${d.price_at_origin != null ? sgnUsd(end - d.price_at_origin) : ''}</span></td><td class="q5-muted">${esc(range)}</td></tr>`);
    }
    return `<p class="q5-eyebrow">Where each run ends · ${esc(ui.horizon)}${tgt ? ' · ' + esc(fmtLocalTs(tgt)) : ''}</p>
      <table class="q5-table"><tbody>${rows.join('')}</tbody></table>
      <p class="q5-muted">Price when the forecast was made: ${d.price_at_origin != null ? usd(d.price_at_origin) : 'not available'}. Chronos-2 shows its median and its q10–q90 price range at that time; TimesFM 2.5 gives one price only.</p>`;
  }

  function evolutionTable(d, ui) {
    const prev = d.vintages && d.vintages[0];
    if (!prev) return '<p class="q5-muted" data-q5="vintage-gap">Previous forecast not available in the archive. The current forecast is shown without inventing a comparison.</p>';
    const rows = [];
    let sharedTime = null;
    for (const model of ['timesfm-2.5-200m', 'chronos-2']) {
      const old = pick(prev, model, ui.variant, ui.horizon), cur = pick(d, model, ui.variant, ui.horizon);
      if (!old || !cur) {
        rows.push('<tr><td>' + esc(MODELS[model].name) + '</td><td colspan="3">No matching forecast in both issues</td></tr>');
        continue;
      }
      const oldMap = new Map(old.target_ts.map((t, i) => [t, model === 'chronos-2' ? (q(old, .5, i) ?? old.point[i]) : old.point[i]]));
      const shared = cur.target_ts.filter((t) => oldMap.has(t));
      if (!shared.length) {
        rows.push('<tr><td>' + esc(MODELS[model].name) + '</td><td colspan="3">No shared future target times</td></tr>');
        continue;
      }
      const t = shared[shared.length - 1];
      if (sharedTime == null || t > sharedTime) sharedTime = t;
      const oldPrice = oldMap.get(t), i = cur.target_ts.indexOf(t);
      const newPrice = model === 'chronos-2' ? (q(cur, .5, i) ?? cur.point[i]) : cur.point[i];
      const delta = newPrice - oldPrice, pct = oldPrice ? delta / oldPrice * 100 : null;
      const cls = delta > 0 ? 'q5-up' : delta < 0 ? 'q5-down' : 'q5-flat';
      rows.push('<tr><td>' + esc(MODELS[model].name) + '</td><td>' + usd(oldPrice) + '</td><td>' + usd(newPrice) + '</td><td class="' + cls + '">' + sgnUsd(delta) + '<br><small>' + (pct == null ? '—' : (delta >= 0 ? '+' : '') + pct.toFixed(2) + '%') + '</small></td></tr>');
    }
    const targetLabel = sharedTime == null ? 'No shared future target time' : fmtLocalTs(sharedTime);
    return '<section class="q5-evolution" data-q5="evolution"><h4>Forecast evolution · ' + esc(fmtLocalTs(prev.origin_ts)) + ' → ' + esc(fmtLocalTs(d.origin_ts)) + '</h4><p class="q5-muted">Compared at the latest shared target time: ' + esc(targetLabel) + '</p><div class="q5-table-wrap"><table class="q5-table"><thead><tr><th>Model</th><th>Previous</th><th>Current</th><th>Change</th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div></section>';
  }

  function scoreCard(ui) {
    const s = SCORECARD[ui.horizon], base = s.mae_final_bps.no_change;
    const names = { 'timesfm-2.5-200m/univariate': 'TimesFM · price only', 'timesfm-2.5-200m/covariates': 'TimesFM · with evidence', 'chronos-2/univariate': 'Chronos-2 · price only', 'chronos-2/covariates': 'Chronos-2 · with evidence' };
    const max = Math.max(...Object.keys(names).map((k) => s.mae_final_bps[k] - base));
    const bars = Object.keys(names).map((k) => { const dd = s.mae_final_bps[k] - base; return `<div class="q5-bar"><span>${esc(names[k])}</span><span class="q5-track"><span class="q5-fill" style="width:${(dd / max * 100).toFixed(0)}%"></span></span><b>+${(dd / 100).toFixed(2)} pt</b></div>`; }).join('');
    const verdict = s.inferential
      ? `<p><b>No model beat “no change” in this backtest.</b> Every run missed the ${esc(ui.horizon)} price by more on average. The gap is clear for Chronos-2 with evidence; for TimesFM price-only it is borderline (it does not survive a sensitivity check). No other difference is clear.</p>`
      : `<p><b>Shown for reference only.</b> At ${esc(ui.horizon)} the backtest has ${s.n_eff} independent windows, below the 60 needed for a verdict. Every run missed by more than “no change” on average.</p>`;
    const cov = s.coverage80 ? `<p class="q5-muted">Chronos-2's q10–q90 range held the actual ${esc(ui.horizon)} price in ${s.coverage80['chronos-2/univariate']} of ${s.n} cases (price only) and ${s.coverage80['chronos-2/covariates']} of ${s.n} (with evidence). A well-sized range would hold about ${Math.round(s.n * 0.8)}: the range is too narrow.</p>` : '';
    return `<section class="q5-card" data-q5="scorecard"><p class="q5-eyebrow">Backtest · did the models beat “no change”?</p>${verdict}
      <p class="q5-muted">Average miss at ${esc(ui.horizon)}: “no change” ${(base / 100).toFixed(2)}% of price. Extra miss of each run, in points:</p>
      <div class="q5-bars">${bars}</div>${cov}
      <p class="q5-muted">${s.n} matched forecast times (${s.n_eff} independent), same times for every run, 9 Oct – 17 Dec 2026. Scorecard run ${esc(SCORECARD.run)}, reviewed. “No change” assumes the price stays where it was when the forecast was made.</p></section>`;
  }

  function banner() { return ''; }

  function renderState(kind, msg) {
    const text = kind === 'loading' ? 'Loading the latest research forecast…'
      : `Research forecast unavailable${msg ? ' (' + esc(msg) + ')' : ''}. The backtest below is unaffected.`;
    return `<div class="q5-banner" role="note" data-q5="state-${kind}">${text}</div><section class="q5-card"><p class="q5-eyebrow">BTC · TimesFM 2.5 &amp; Chronos-2</p><p class="q5-muted">${text}</p></section>`;
  }

  function render(d, ui, now, opts) {
    const o = opts || {};
    const seg = (name, list, cur) => `<div class="q5-seg" role="group">${list.map(([v, l]) => `<button type="button" data-q5="${name}" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div>`;
    const chip = (k, label, color) => `<button type="button" class="q5-chip" data-q5="show" data-v="${k}" aria-pressed="${ui.show[k]}"><span class="q5-dot" style="background:${color}"></span>${label}</button>`;
    const svg = chart(d, ui);
    const histCoverage = d.history.concat(Array.isArray(d.actualHistory) ? d.actualHistory : []).filter(h=>h.ts<=d.origin_ts).reduce((m,h)=>Math.min(m,h.ts),d.origin_ts);
    const coverageDays = (d.origin_ts-histCoverage)/864e5;
    const historyGap = ui.range==='30D' && coverageDays < 29;
    const previousGapHours = d.vintages&&d.vintages[0] ? Math.round((d.origin_ts-d.vintages[0].origin_ts)/3600e3) : null;
    const sel = ['chronos-2', 'timesfm-2.5-200m'].map((m) => refusal(d, m, ui.variant, ui.horizon)).filter(Boolean);
    const body = historyGap ? `<div class="q5-empty" data-q5="history-gap"><b>30-day BTC history is not available.</b> Verified history currently covers ${coverageDays.toFixed(1)} days. The chart will not stretch shorter history to look like 30 days.</div>` : svg || `<div class="q5-empty" data-q5="state-insufficient"><b>Not enough data for this forecast.</b> ${sel.length ? esc(REASON[sel[0].reason] || sel[0].reason) + '. ' : ''}The next issue is due ${esc(fmtTs(status(d, now).next))}.</div>`;
    const currentPrice = d.current_price == null ? 'latest price unavailable' : 'BTC ' + usd(d.current_price);
    return `<details class="q5-card q5-portfolio-fold" data-q5="portfolio-fold">
        <summary class="q5-portfolio-summary"><span><span class="q5-eyebrow">BTC · TimesFM 2.5 &amp; Chronos-2</span><strong>BTC forecast · new model feeding</strong><small>${esc(fmtLocalTs(d.origin_ts))} · ${esc(currentPrice)}</small></span><span class="q5-fold-indicator" aria-hidden="true">＋</span></summary>
        <div class="q5-portfolio-content">
          <div class="q5-controls">${seg('variant', [['covariates', 'With evidence'], ['univariate', 'Price only']], ui.variant)}${seg('horizon', [['12h', '12 h'], ['24h', '24 h']], ui.horizon)}</div>
          ${body}
          <p class="q5-schedule" data-q5="schedule"><span>Issued <b>${esc(fmtLocalTs(d.origin_ts))}</b></span><span>Previous <b>${d.vintages && d.vintages[0] ? esc(fmtLocalTs(d.vintages[0].origin_ts)) : 'not available'}</b></span><span>Next <b>${esc(fmtLocalTs(status(d,now).next))}</b></span>${status(d,now).stale ? '<span data-q5="stale" class="q5-stale">Stale: more than two 3-hour cycles old</span>' : ''}<span class="q5-tz">Barcelona time</span></p>
          <div class="q5-controls">${seg('range', [['3H', '3 hours'], ['24H', '24 h'], ['7D', '7 days'], ['30D', '30 days']], ui.range)}</div>
          <details class="q5-explain" data-q5="legend">
            <summary>Legend — How to read this chart</summary>
            <div class="q5-explain-row"><b>1 · Market (real data)</b><span><i class="q5-swatch" style="background:#22D3EE"></i> BTC actual: observed Bitcoin prices (cyan). <i class="q5-swatch" style="background:#FFFFFF"></i> BTC trend: white linear trend through the visible historical prices.</span></div>
            <div class="q5-explain-row"><b>2 · Forecasts (two models)</b><span><i class="q5-swatch" style="background:#FDE047"></i> TimesFM 2.5: yellow short-dashed point forecast. <i class="q5-swatch" style="background:#A78BFA"></i> Chronos-2: purple long-dashed median forecast.</span></div>
            <div class="q5-explain-row"><b>3 · Forecast versions</b><span>Current forecast: yellow TimesFM and purple Chronos dashed lines, with filled uncertainty ranges. Previous forecast: lighter dashed model lines and pale outlined ranges from the earlier issue (+${previousGapHours == null ? "—" : previousGapHours + " h"}).</span></div>
            <div class="q5-explain-row"><b>4 · Uncertainty (ranges)</b><span><i class="q5-swatch" style="background:#EC4899"></i> Pink inner band/bars: Chronos q25–q75 (middle 50%). <i class="q5-swatch" style="background:#A855F7"></i> Purple outer band/bars: q10–q90 (wider 80%). Model ranges, not guarantees or touch probabilities.</span></div>
            <div class="q5-explain-row"><b>5 · Forecast revision</b><span>The evolution table compares previous and current forecasts at the same future target time (Barcelona time). Positive delta means higher; negative delta means lower. This is a price revision, not a probability change.</span></div>
          </details>
          <p class="q5-muted">“With evidence” runs also read the A1 source scores and V1 composite known at that time. TimesFM is a point forecast; its uncertainty ranges are not available in the current data.</p>
          ${endTable(d, ui)}
          ${evolutionTable(d, ui)}
        </div>
      </details>`;
  }

  // ---- data source and mounting (several mounts share one fetch)
  const cache = { at: 0, promise: null, actualAt: 0, actualPromise: null, actualKey: null, historyAt: 0, historyPromise: null, historyKey: null };

  // Fetch real BTC candles after the forecast origin. The research payload is a point-in-time snapshot
  // and intentionally contains no post-origin observations; this live overlay is display-only.
  function fetchActualSinceOrigin(fetchImpl, originTs, now, force) {
    if (now <= originTs) return Promise.resolve([]);
    if (!force && cache.actualPromise && cache.actualKey === originTs && Date.now() - cache.actualAt < REFRESH_MS) return cache.actualPromise;
    cache.actualAt = Date.now();
    cache.actualKey = originTs;
    cache.actualPromise = fetchImpl(HYPERLIQUID_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'candleSnapshot', req: { coin: 'BTC', interval: '1h', startTime: originTs, endTime: now } })
    }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then((rows) => Array.isArray(rows) ? rows.map((c) => ({ ts: Number(c.t), price: Number(c.c) }))
        .filter((p) => isNum(p.ts) && isNum(p.price) && p.ts > originTs && p.ts <= now)
        .sort((a, b) => a.ts - b.ts) : [])
      .catch(() => []);
    return cache.actualPromise;
  }
  function fetchActualHistory(fetchImpl, originTs, force) {
    const start = originTs - 30 * 864e5;
    if (!force && cache.historyPromise && cache.historyKey === originTs && Date.now() - cache.historyAt < REFRESH_MS) return cache.historyPromise;
    cache.historyAt = Date.now(); cache.historyKey = originTs;
    cache.historyPromise = fetchImpl(HYPERLIQUID_URL, { method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({type:'candleSnapshot',req:{coin:'BTC',interval:'1h',startTime:start,endTime:originTs}}) })
      .then(r=>{if(!r.ok) throw new Error('HTTP '+r.status); return r.json();})
      .then(rows=>Array.isArray(rows)?rows.map(c=>({ts:Number(c.t),price:Number(c.c)})).filter(p=>isNum(p.ts)&&isNum(p.price)&&p.ts<originTs).sort((a,b)=>a.ts-b.ts):[])
      .catch(()=>[]);
    return cache.historyPromise;
  }
  function fetchLatest(fetchImpl, url, force) {
    if (!force && cache.promise && Date.now() - cache.at < REFRESH_MS) return cache.promise;
    cache.at = Date.now();
    cache.promise = fetchImpl(url, { cache: 'no-store', credentials: 'omit' })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(normalize)
      .catch((e) => ({ ok: false, error: e && e.message ? e.message : 'network error' }));
    return cache.promise;
  }

  // Re-render without losing which folds are open (the card itself, the legend).
  function paint(el, html) {
    const open = new Set([...el.querySelectorAll ? el.querySelectorAll('details[data-q5][open]') : []].map((x) => x.dataset.q5));
    el.innerHTML = html();
    if (el.querySelectorAll) for (const x of el.querySelectorAll('details[data-q5]')) if (open.has(x.dataset.q5)) x.open = true;
  }

  function newUi() { return { variant: 'covariates', horizon: '24h', range: '24H', show: { timesfm: true, chronos: true, cone: true } }; }

  function bind(el) {
    if (el._q5) return el._q5;
    const m = { ui: newUi(), data: null, fixture: false, seq: 0 };
    el._q5 = m;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-q5][data-v]');
      if (!b || !m.data) return;
      const k = b.dataset.q5, v = b.dataset.v;
      if (k === 'show') m.ui.show[v] = !m.ui.show[v]; else if (k in m.ui) m.ui[k] = v; else return;
      paint(el, () => render(m.data, m.ui, Date.now(), { fixture: m.fixture }));
    });
    return m;
  }

  function load(el, opts) {
    const o = opts || {};
    const m = bind(el);
    const fixture = !!o.fixture;
    const seq = ++m.seq;
    if (!m.data) el.innerHTML = renderState('loading');
    const fetchImpl = o.fetchImpl || (root.fetch && root.fetch.bind(root));
    return fetchLatest(fetchImpl, fixture ? FIXTURE_URL : LIVE_URL, !!o.force).then(async (res) => {
      if (seq !== m.seq) return;
      if (!res.ok) { if (!m.data) el.innerHTML = renderState('unavailable', res.error); return; }
      const now = o.now || Date.now();
      const actual = fixture ? [] : await fetchActualSinceOrigin(fetchImpl, res.data.origin_ts, now, !!o.force);
      const actualHistory = fixture ? [] : await fetchActualHistory(fetchImpl, res.data.origin_ts, !!o.force);
      const vintages = fixture ? [] : (res.data.vintages && res.data.vintages.length ? res.data.vintages : await fetchPreviousVintages(fetchImpl, res.data, !!o.force));
      if (seq !== m.seq) return;
      const last = actual.length ? actual[actual.length - 1].price : null;
      m.data = { ...res.data, actual, actualHistory, vintages, current_price: last }; m.fixture = fixture;
      paint(el, () => render(m.data, m.ui, now, { fixture }));
    });
  }

  root.Qui49Forecast = { normalize, render, renderState, status, load, bind, pick, fetchPreviousVintages, SCORECARD, LIVE_URL, HYPERLIQUID_URL, FIXTURE_URL, ISSUE_BASE, STALE_MS, RANGE_MS, _cache: cache };
})(typeof window !== 'undefined' ? window : globalThis);
