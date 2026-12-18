// QUI-53 ETF Flows dashboard (owner-only research view, CryptoETF.today via PulseWorkerV2 /api/research/cryptoetf).
//
// Pure mapping + rendering + a small controller. No credentials live here: the Worker route requires an owner bearer
// token, which must never reach this public static app (QUI-53 Phase 2 handoff). Until an owner-approved access path
// exists the live source is "unavailable" and the view says so; it never prompts for, stores or sends a token.
// Fixture mode (#etf-flows?fixture=1, or the test hook) renders an ILLUSTRATIVE payload that is labelled as such everywhere.
//
// Semantics preserved from the Worker adapter (cryptoetf/api.js):
//   * values are USD millions as published; zero is a reported value; null/absent is "not published" and is never
//     coerced to zero; missing assets are listed, not imputed;
//   * provider symbols are kept (provider_symbol, used for requests); `symbol` is the project display symbol (HYP->HYPE);
//   * for calendar-zero assets (BTC, ETH, SOL, XRP, HYPE) a zero total on a weekend in the fund-flow history is the
//     provider's calendar placeholder, flagged as such rather than shown as a real zero flow.
(function (root) {
  'use strict';

  const SOURCE_NAME = 'CryptoETF.today';
  const SOURCE_URL = 'https://cryptoetf.today';
  const STALE_OBSERVATION_DAYS = 4;

  // ------------------------------------------------------------------------------------------------ helpers
  function esc(v) {
    return String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const displaySymbol = (providerSymbol) => (providerSymbol === 'HYP' ? 'HYPE' : providerSymbol);

  // 'value' | 'zero' | 'missing' — zero is a real published value, missing is null/absent/non-numeric.
  function valueState(v) { return !isNum(v) ? 'missing' : v === 0 ? 'zero' : 'value'; }

  function fmtUsdM(v, { signed = false } = {}) {
    if (!isNum(v)) return 'not published';
    const sign = signed ? (v > 0 ? '+' : v < 0 ? '−' : '') : (v < 0 ? '−' : '');
    const a = Math.abs(v);
    const body = a >= 1000 ? '$' + (a / 1000).toFixed(2) + 'B' : '$' + a.toFixed(1) + 'M';
    return sign + body;
  }
  function fmtNum(v, digits = 0) {
    return isNum(v) ? v.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }) : 'not published';
  }
  function fmtPct(v, digits = 2) { return isNum(v) ? v.toFixed(digits) + '%' : 'not published'; }
  function isWeekend(date) { const d = new Date(date + 'T00:00:00Z').getUTCDay(); return d === 0 || d === 6; }
  function fmtTs(ts) {
    if (typeof ts !== 'string' || !Number.isFinite(Date.parse(ts))) return 'unknown';
    return new Date(ts).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  }

  // ------------------------------------------------------------------------------------------------ mapping
  // Maps the Worker JSON to a view model. Returns { ok: true, vm } or { ok: false, code, error }.
  function mapResponse(json, { nowTs = Date.now() } = {}) {
    if (!json || typeof json !== 'object') return { ok: false, code: 'MALFORMED', error: 'Response is not an object.' };
    if (json.ok === false) return { ok: false, code: json.code || 'PROVIDER_ERROR', error: json.error || 'The research API reported an error.' };
    const summary = json.summary || {}, weekly = json.weekly || {}, funds = json.funds || {}, coverage = json.coverage || {};
    if (!Array.isArray(summary.assets) || !Array.isArray(weekly.assets) || !Array.isArray(funds.assets) || !Array.isArray(funds.funds)) {
      return { ok: false, code: 'MALFORMED', error: 'Response is missing summary, weekly or fund sections.' };
    }
    const order = [], byProvider = new Map();
    const touch = (row) => {
      const p = row && typeof row.provider_symbol === 'string' ? row.provider_symbol : null;
      if (!p) return null;
      if (!byProvider.has(p)) {
        byProvider.set(p, { provider_symbol: p, symbol: displaySymbol(p), asset: row.asset ?? null, daily: null, weekly: null, aggregate: null, fund_count: 0 });
        order.push(p);
      }
      return byProvider.get(p);
    };
    for (const r of summary.assets) { const a = touch(r); if (a) a.daily = { date: r.date ?? null, net_flow_usd_m: isNum(r.net_flow_usd_m) ? r.net_flow_usd_m : null, observation_age_days: isNum(r.observation_age_days) ? r.observation_age_days : null }; }
    for (const r of weekly.assets) { const a = touch(r); if (a) a.weekly = { net_flow_usd_m: isNum(r.net_flow_usd_m) ? r.net_flow_usd_m : null, average_daily_usd_m: isNum(r.average_daily_usd_m) ? r.average_daily_usd_m : null, positive_days: r.positive_days ?? null, negative_days: r.negative_days ?? null }; }
    for (const r of funds.assets) { const a = touch(r); if (a) { a.asset = a.asset ?? r.asset ?? null; a.aggregate = { total_net_assets_usd_m: isNum(r.total_net_assets_usd_m) ? r.total_net_assets_usd_m : null, date: r.date ?? null, coins_held: isNum(r.coins_held) ? r.coins_held : null, coins_date: r.coins_date ?? null, supply_share_pct: isNum(r.supply_share_pct) ? r.supply_share_pct : null }; } }
    const fundList = funds.funds.filter((f) => f && typeof f.ticker === 'string').map((f) => ({ ...f, display_symbol: displaySymbol(f.provider_symbol || f.symbol) }));
    for (const f of fundList) { const a = byProvider.get(f.provider_symbol); if (a) a.fund_count += 1; }
    const missing = arr(coverage.missing_assets).map(String);
    for (const m of missing) if (![...byProvider.values()].some((a) => a.symbol === m || a.provider_symbol === m)) {
      byProvider.set(m, { provider_symbol: m, symbol: displaySymbol(m), asset: null, daily: null, weekly: null, aggregate: null, fund_count: 0, listed_missing: true });
      order.push(m);
    }
    const assets = order.map((p) => byProvider.get(p));
    // Sort: by reported AUM, descending; assets without a published AUM keep provider order after them.
    const ranked = assets.map((a, i) => ({ a, i })).sort((x, y) => {
      const ax = x.a.aggregate?.total_net_assets_usd_m, ay = y.a.aggregate?.total_net_assets_usd_m;
      if (isNum(ax) && isNum(ay)) return ay - ax; if (isNum(ax)) return -1; if (isNum(ay)) return 1; return x.i - y.i;
    }).map((x) => x.a);

    // KPIs. Sums only over published numbers; each KPI states how many assets contributed.
    const aum = ranked.map((a) => a.aggregate?.total_net_assets_usd_m).filter(isNum);
    const dailyDates = ranked.map((a) => a.daily?.date).filter((d) => typeof d === 'string').sort();
    const latestDate = dailyDates.length ? dailyDates[dailyDates.length - 1] : null;
    const onLatest = ranked.filter((a) => a.daily?.date === latestDate && isNum(a.daily?.net_flow_usd_m));
    const weeklyVals = ranked.map((a) => a.weekly?.net_flow_usd_m).filter(isNum);
    const updatedAt = json.provider_updated_at || summary.updated_at || null;
    const ageH = updatedAt && Number.isFinite(Date.parse(updatedAt)) ? (nowTs - Date.parse(updatedAt)) / 3_600_000 : null;
    const staleAssets = ranked.filter((a) => isNum(a.daily?.observation_age_days) && a.daily.observation_age_days > STALE_OBSERVATION_DAYS).map((a) => a.symbol);
    const vm = {
      source: { name: (json.source && json.source.name) || SOURCE_NAME, url: SOURCE_URL, license: (json.source && json.source.license) || null },
      status: json.status || null,
      provider_updated_at: updatedAt,
      provider_age_hours: ageH === null ? null : Math.round(ageH * 10) / 10,
      stale: summary.response_freshness === 'stale' || (ageH !== null && ageH > 96),
      stale_assets: staleAssets,
      window: { from: weekly.from || null, to: weekly.to || null },
      coverage: { provider_asset_count: isNum(coverage.provider_asset_count) ? coverage.provider_asset_count : assets.length,
        summary_asset_count: coverage.summary_asset_count ?? null, weekly_asset_count: coverage.weekly_asset_count ?? null,
        missing_assets: missing.map(displaySymbol), unknown_provider_symbols: arr(coverage.unknown_provider_symbols),
        fund_count: isNum(funds.fund_count) ? funds.fund_count : fundList.length },
      kpis: {
        total_aum_usd_m: aum.length ? aum.reduce((s, v) => s + v, 0) : null, aum_assets: aum.length,
        latest_daily_date: latestDate, latest_daily_usd_m: onLatest.length ? onLatest.reduce((s, a) => s + a.daily.net_flow_usd_m, 0) : null,
        latest_daily_assets: onLatest.length,
        weekly_usd_m: weeklyVals.length ? weeklyVals.reduce((s, v) => s + v, 0) : null, weekly_assets: weeklyVals.length,
      },
      semantics: json.data_semantics || null,
      calendar_zero_symbols: arr(json.data_semantics && json.data_semantics.calendar_zero_symbols).map(displaySymbol),
      assets: ranked,
      funds: fundList,
      fund_flows: mapFundFlows(json.fund_flows),
    };
    vm.partial = vm.coverage.missing_assets.length > 0;
    vm.empty = ranked.length === 0;
    return { ok: true, vm };
  }

  function mapFundFlows(ff) {
    if (!ff || !Array.isArray(ff.days)) return null;
    const days = ff.days.filter((d) => d && typeof d.date === 'string').map((d) => ({
      date: d.date, total_usd_m: isNum(d.total_usd_m) ? d.total_usd_m : null,
      funds: arr(d.funds).map((f) => ({ ticker: f.ticker, issuer: f.issuer ?? null, net_flow_usd_m: isNum(f.net_flow_usd_m) ? f.net_flow_usd_m : null })),
    })).sort((a, b) => (a.date < b.date ? -1 : 1));
    return { symbol: ff.symbol || displaySymbol(ff.provider_symbol), provider_symbol: ff.provider_symbol || null,
      updated_at: ff.updated_at || null, window_days: ff.window_days ?? null, days };
  }

  // A fund-flow day's kind: 'placeholder' (calendar-zero asset, weekend, zero total), 'zero', 'value' or 'missing'.
  function dayKind(day, symbol, calendarZero) {
    if (!isNum(day.total_usd_m)) return 'missing';
    if (day.total_usd_m === 0 && calendarZero.includes(symbol) && isWeekend(day.date)) return 'placeholder';
    return day.total_usd_m === 0 ? 'zero' : 'value';
  }

  // ------------------------------------------------------------------------------------------------ rendering
  function badge(text, tone) { return `<span class="etf-badge etf-${tone}">${esc(text)}</span>`; }

  function renderBanners(vm, { fixture }) {
    const out = [];
    if (fixture) out.push(`<div class="etf-banner etf-warn" role="note" data-etf="fixture-banner"><b>Illustrative fixture — not live data.</b> Every figure on this screen comes from a test fixture and must not be read as a provider value.</div>`);
    if (vm.stale) out.push(`<div class="etf-banner etf-warn" role="status" data-etf="stale">Provider data is stale: last update ${esc(fmtTs(vm.provider_updated_at))}${vm.provider_age_hours !== null ? ` (${esc(vm.provider_age_hours)} h ago)` : ''}.</div>`);
    if (vm.stale_assets.length) out.push(`<div class="etf-banner etf-info" role="status" data-etf="stale-assets">Latest daily observation older than ${STALE_OBSERVATION_DAYS} days for: ${esc(vm.stale_assets.join(', '))}.</div>`);
    if (vm.partial) out.push(`<div class="etf-banner etf-info" role="status" data-etf="partial">Partial coverage: no published data yet for ${esc(vm.coverage.missing_assets.join(', '))}. These are shown as missing, never as zero.</div>`);
    return out.join('');
  }

  function renderKpis(vm) {
    const k = vm.kpis, n = vm.coverage.provider_asset_count;
    const tile = (label, value, sub, key) => `<div class="etf-kpi" data-etf="kpi-${key}"><p class="etf-eyebrow">${esc(label)}</p><p class="etf-kpi-v">${esc(value)}</p><p class="etf-muted">${sub}</p></div>`;
    return `<div class="etf-kpis">${
      tile('Total ETF AUM', fmtUsdM(k.total_aum_usd_m), `Sum of ${k.aum_assets} of ${n} asset aggregates with a published value`, 'aum')}${
      tile('Latest daily net flow', fmtUsdM(k.latest_daily_usd_m, { signed: true }), k.latest_daily_date ? `${esc(k.latest_daily_date)} · ${k.latest_daily_assets} assets observed that day; other assets' latest dates differ` : 'No published observation', 'daily')}${
      tile('7-day net flow', fmtUsdM(k.weekly_usd_m, { signed: true }), vm.window.from ? `${esc(vm.window.from)} → ${esc(vm.window.to)} (UTC, inclusive) · ${k.weekly_assets} assets` : 'Window not reported', 'weekly')}${
      tile('Coverage', `${vm.coverage.fund_count} funds · ${n} assets`, vm.coverage.missing_assets.length ? `${vm.coverage.missing_assets.length} asset(s) without data` : 'All provider assets reporting', 'coverage')}</div>`;
  }

  function flowCell(v) {
    const st = valueState(v);
    if (st === 'missing') return `<span class="etf-missing" data-state="missing">not published</span>`;
    return `<span class="${st === 'zero' ? 'etf-zero' : v > 0 ? 'etf-pos' : 'etf-neg'}" data-state="${st}">${esc(fmtUsdM(v, { signed: true }))}</span>`;
  }

  function renderAssetTable(vm, selected) {
    const cards = vm.assets.map((a) => {
      const ag = a.aggregate || {}, d = a.daily || {}, w = a.weekly || {};
      const sel = a.provider_symbol === selected;
      const flowTone = isNum(d.net_flow_usd_m) ? (d.net_flow_usd_m > 0 ? 'etf-flow-up' : d.net_flow_usd_m < 0 ? 'etf-flow-down' : 'etf-flow-flat') : 'etf-flow-unknown';
      const aum = isNum(ag.total_net_assets_usd_m) ? esc(fmtUsdM(ag.total_net_assets_usd_m)) : '<span class="etf-missing">not published</span>';
      const days = w.positive_days == null ? '<span class="etf-missing">—</span>' : esc(w.positive_days + ' / ' + w.negative_days);
      return `<button type="button" class="etf-asset-tile ${flowTone} ${sel ? 'etf-sel' : ''}" data-etf-select="${esc(a.provider_symbol)}" aria-pressed="${sel}" aria-label="Select ${esc(a.symbol)} ETF details">
        <span class="etf-tile-head"><b>${esc(a.symbol)}</b><span class="etf-tile-aum"><small>AUM</small> ${aum}</span></span>
        ${a.listed_missing ? badge('missing', 'info') : ''}
        <span class="etf-tile-daily"><small>Daily</small><strong>${flowCell(d.net_flow_usd_m)}</strong><time>${d.date ? esc(d.date) : '—'}</time></span>
        <span class="etf-tile-weekly"><small>7-day</small><strong>${flowCell(w.net_flow_usd_m)}</strong></span>
        <span class="etf-tile-foot"><span>↕ ${days} days</span><span>▱ ${a.fund_count} funds</span></span>
      </button>`;
    }).join('');
    const rows = vm.assets.map((a) => {
      const ag = a.aggregate || {}, d = a.daily || {}, w = a.weekly || {};
      const sel = a.provider_symbol === selected;
      return `<tr class="${sel ? 'etf-sel' : ''}" data-etf-asset="${esc(a.provider_symbol)}">
        <td data-label="Asset"><button type="button" class="etf-link" data-etf-select="${esc(a.provider_symbol)}" aria-pressed="${sel}">${esc(a.symbol)}</button>${a.listed_missing ? ' ' + badge('missing', 'info') : ''}</td>
        <td data-label="AUM">${isNum(ag.total_net_assets_usd_m) ? esc(fmtUsdM(ag.total_net_assets_usd_m)) : '<span class="etf-missing">not published</span>'}</td>
        <td data-label="Latest daily">${flowCell(d.net_flow_usd_m)}<span class="etf-muted etf-date">${d.date ? esc(d.date) : ''}</span></td>
        <td data-label="7-day">${flowCell(w.net_flow_usd_m)}</td>
        <td data-label="Up / down days">${w.positive_days == null ? '<span class="etf-missing">—</span>' : esc(w.positive_days + ' / ' + w.negative_days)}</td>
        <td data-label="Funds">${a.fund_count}</td></tr>`;
    }).join('');
    return `<div class="etf-asset-grid" data-etf="asset-grid">${cards}</div><table class="etf-table" data-etf="asset-table"><thead><tr><th>Asset</th><th>AUM</th><th>Latest daily</th><th>7-day</th><th>Up / down days</th><th>Funds</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function renderHistory(ff, vm) {
    if (!ff) return `<p class="etf-muted" data-etf="history-none">No fund-level history loaded for this asset.</p>`;
    if (!ff.days.length) return `<p class="etf-muted" data-etf="history-empty">The provider returned no fund-level flow days for ${esc(ff.symbol)}.</p>`;
    const vals = ff.days.map((d) => d.total_usd_m).filter(isNum);
    const max = Math.max(1, ...vals.map(Math.abs));
    const W = 640, H = 160, mid = H / 2, bw = W / ff.days.length;
    const bars = ff.days.map((d, i) => {
      const kind = dayKind(d, ff.symbol, vm.calendar_zero_symbols);
      const x = (i * bw + bw * 0.15).toFixed(1), w = (bw * 0.7).toFixed(1);
      const label = `${d.date}: ${kind === 'placeholder' ? 'weekend calendar placeholder (provider zero)' : kind === 'missing' ? 'not published' : fmtUsdM(d.total_usd_m, { signed: true })}`;
      if (kind === 'missing' || kind === 'placeholder' || kind === 'zero') {
        return `<rect x="${x}" y="${mid - 1}" width="${w}" height="2" class="etf-bar-${kind}" data-kind="${kind}"><title>${esc(label)}</title></rect>`;
      }
      const h = Math.max(1, Math.abs(d.total_usd_m) / max * (mid - 6));
      return `<rect x="${x}" y="${(d.total_usd_m > 0 ? mid - h : mid).toFixed(1)}" width="${w}" height="${h.toFixed(1)}" class="${d.total_usd_m > 0 ? 'etf-bar-pos' : 'etf-bar-neg'}" data-kind="value"><title>${esc(label)}</title></rect>`;
    }).join('');
    const placeholders = ff.days.filter((d) => dayKind(d, ff.symbol, vm.calendar_zero_symbols) === 'placeholder').length;
    return `<svg viewBox="0 0 ${W} ${H}" class="etf-chart" role="img" aria-label="Daily net flow for ${esc(ff.symbol)} ETFs, ${esc(ff.days[0].date)} to ${esc(ff.days[ff.days.length - 1].date)}" data-etf="history-chart"><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" class="etf-axis"/>${bars}</svg>
      <p class="etf-muted">${esc(ff.days[0].date)} → ${esc(ff.days[ff.days.length - 1].date)} (UTC) · ${ff.days.length} days · provider window ${esc(ff.window_days ?? '?')} days · updated ${esc(fmtTs(ff.updated_at))}${placeholders ? ` · ${placeholders} weekend calendar placeholder day(s) shown flat, not as real zero flows` : ''}</p>`;
  }

  function renderAssetDetail(vm, providerSymbol, ffState) {
    const a = vm.assets.find((x) => x.provider_symbol === providerSymbol);
    if (!a) return '';
    const ag = a.aggregate || {};
    const funds = vm.funds.filter((f) => f.provider_symbol === providerSymbol)
      .sort((x, y) => (isNum(y.net_assets_usd_m) ? y.net_assets_usd_m : -Infinity) - (isNum(x.net_assets_usd_m) ? x.net_assets_usd_m : -Infinity));
    const ff = ffState && ffState.symbol === providerSymbol ? ffState : null;
    let history;
    if (!ff || ff.status === 'loading') history = `<p class="etf-muted" role="status" data-etf="history-loading">Loading fund-level history…</p>`;
    else if (ff.status === 'error') history = `<p class="etf-err" role="alert" data-etf="history-error">Fund-level history unavailable: ${esc(ff.error)}</p>`;
    else history = renderHistory(ff.data, vm);
    return `<section class="etf-card" data-etf="asset-detail" aria-labelledby="etfDetailTitle">
      <p class="etf-eyebrow">Asset detail</p><h3 id="etfDetailTitle" class="etf-h3">${esc(a.symbol)}${a.symbol !== a.provider_symbol ? ` <span class="etf-muted">(provider symbol ${esc(a.provider_symbol)})</span>` : ''}</h3>
      <div class="etf-stats">
        <div><p class="etf-eyebrow">Aggregate AUM</p><p>${esc(fmtUsdM(ag.total_net_assets_usd_m))}</p><p class="etf-muted">${ag.date ? 'as of ' + esc(ag.date) : ''}</p></div>
        <div><p class="etf-eyebrow">Coins held</p><p>${esc(fmtNum(ag.coins_held))}</p><p class="etf-muted">${ag.coins_date ? 'as of ' + esc(ag.coins_date) : ''}</p></div>
        <div><p class="etf-eyebrow">Share of supply</p><p>${esc(fmtPct(ag.supply_share_pct))}</p></div>
        <div><p class="etf-eyebrow">Latest daily</p><p>${flowCell(a.daily?.net_flow_usd_m)}</p><p class="etf-muted">${a.daily?.date ? esc(a.daily.date) : ''}</p></div>
        <div><p class="etf-eyebrow">7-day</p><p>${flowCell(a.weekly?.net_flow_usd_m)}</p></div>
      </div>
      <h4 class="etf-h4">Daily net flow history</h4>${history}
      <h4 class="etf-h4">Funds (${funds.length})</h4>${renderFunds(funds)}</section>`;
  }

  function renderFunds(funds) {
    if (!funds.length) return `<p class="etf-muted" data-etf="funds-empty">The provider lists no funds for this asset.</p>`;
    const opt = (v, f) => (v == null ? '<span class="etf-missing">not published</span>' : esc(f(v)));
    const rows = funds.map((f) => {
      const w = f.fee_waiver, s = f.staking;
      const waiver = w ? `${esc(fmtPct(w.feePct ?? w.fee_pct))}${w.until ? ' until ' + esc(w.until) : ''}${isNum(w.aumCapUsdM ?? w.aum_cap_usd_m) ? ' (cap ' + esc(fmtUsdM(w.aumCapUsdM ?? w.aum_cap_usd_m)) + ')' : ''}` : '<span class="etf-missing">none published</span>';
      const staking = s ? `${esc(s.status)}${isNum(s.yield_net_pct) ? ' · ' + esc(fmtPct(s.yield_net_pct)) + ' net' : ''}` : '<span class="etf-missing">not published</span>';
      const link = s && typeof s.filing_url === 'string' && /^https:\/\//i.test(s.filing_url) ? ` <a class="etf-link" href="${esc(s.filing_url)}" target="_blank" rel="noopener noreferrer">filing</a>` : '';
      return `<tr data-etf-fund="${esc(f.ticker)}"><td data-label="Fund"><b>${esc(f.ticker)}</b><div class="etf-muted">${esc(f.name)}</div></td>
        <td data-label="Issuer">${esc(f.issuer)}</td>
        <td data-label="AUM">${opt(f.net_assets_usd_m, (v) => fmtUsdM(v))}${f.net_assets_date ? `<div class="etf-muted">${esc(f.net_assets_date)}</div>` : ''}</td>
        <td data-label="Holdings">${opt(f.coins_held, (v) => fmtNum(v, 2))}</td>
        <td data-label="Effective fee">${opt(f.effective_fee_pct, (v) => fmtPct(v))}</td>
        <td data-label="Fee waiver">${waiver}</td>
        <td data-label="Fee revenue / yr">${opt(f.fee_revenue_usd_m_per_year, (v) => fmtUsdM(v))}</td>
        <td data-label="Staking">${staking}${link}</td></tr>`;
    }).join('');
    return `<table class="etf-table" data-etf="fund-table"><thead><tr><th>Fund</th><th>Issuer</th><th>AUM</th><th>Holdings</th><th>Effective fee</th><th>Fee waiver</th><th>Fee revenue / yr</th><th>Staking</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function renderAttribution(vm, { fixture }) {
    return `<p class="etf-muted etf-attr" data-etf="attribution">Source: <a class="etf-link" href="${SOURCE_URL}" target="_blank" rel="noopener noreferrer">${esc(vm.source.name)}</a>${fixture ? ' (fixture shape only)' : ''} · provider update ${esc(fmtTs(vm.provider_updated_at))} · values in USD millions as published, T+1 UTC, newest date may be revised · research only, owner-only, non-commercial.</p>`;
  }

  function renderDashboard(vm, ui) {
    if (vm.empty) return renderBanners(vm, ui) + `<section class="etf-card" data-etf="empty"><p>The provider returned no assets.</p></section>`;
    return renderBanners(vm, ui) + renderKpis(vm) +
      `<section class="etf-card" aria-labelledby="etfAssetsTitle"><p class="etf-eyebrow">All provider assets</p><h3 id="etfAssetsTitle" class="etf-h3">Assets</h3>${renderAssetTable(vm, ui.selected)}</section>` +
      (ui.selected ? renderAssetDetail(vm, ui.selected, ui.fundFlows) : '') + renderAttribution(vm, ui);
  }

  // The owner view is served by the Worker itself (QUI-53 option A): the Research Lab session works only on that origin.
  const OWNER_VIEW_URL = 'https://pulseworker-v2.quiquandon.workers.dev/research-lab/etf-flows';
  const SIGNIN_PATH = '/research-lab/signin';

  function renderState(kind, detail) {
    const msg = {
      loading: 'Loading ETF flows…',
      'owner-access-required': 'Live ETF data is owner-only, so this public app makes no request for it. Open the owner view on the Worker (sign in once per device).',
      'signin-required': 'Sign in once on this device to see live ETF flows.',
      error: 'ETF flows could not be loaded: ' + (detail || 'unknown error') + '.',
    }[kind];
    const link = kind === 'owner-access-required' ? `<p><a class="etf-btn" data-etf="owner-view-link" href="${OWNER_VIEW_URL}" target="_blank" rel="noopener noreferrer">Open owner view ↗</a></p>`
      : kind === 'signin-required' ? `<p><a class="etf-btn" data-etf="signin-link" href="${SIGNIN_PATH}">Sign in</a></p>` : '';
    return `<section class="etf-card" role="${kind === 'error' ? 'alert' : 'status'}" data-etf="state-${kind}"><p>${esc(msg)}</p>${link}</section>`;
  }

  // ------------------------------------------------------------------------------------------------ controller
  // A source is { kind, overview(): Promise<json>, asset(providerSymbol): Promise<json> }. The public app uses only the
  // "unavailable" and "fixture" sources. liveSource is used only by the Worker-origin owner page (/research-lab/etf-flows):
  // a same-origin request that carries the HttpOnly session cookie and the custom header, never a token.
  const unavailableSource = { kind: 'unavailable' };
  function liveSource(fetchImpl, apiPath = '/api/research/cryptoetf') {
    const get = (qs) => fetchImpl(apiPath + qs, { credentials: 'same-origin', cache: 'no-store', headers: { 'X-CryptoPulse-Research': '1', Accept: 'application/json' } })
      .then(async (r) => {
        let j = null; try { j = await r.json(); } catch (_e) { j = null; }
        if (r.status === 401) { const e = new Error('not signed in'); e.signin = true; throw e; }
        if (!r.ok) throw new Error((j && j.error) || 'HTTP ' + r.status);
        return j;
      });
    return { kind: 'live', overview: () => get(''), asset: (sym) => get('?asset=' + encodeURIComponent(sym)) };
  }
  function fixtureSource(fetchImpl) {
    const get = () => fetchImpl('assets/etf-flows-fixture.json', { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error('fixture HTTP ' + r.status); return r.json(); });
    // Fixture freshness is judged against the fixture's own clock, so a dated fixture never shows a false stale banner.
    return { kind: 'fixture', nowTs: (j) => Date.parse(j.provider_updated_at) + 2 * 3_600_000, overview: () => get().then((j) => ({ ...j, fund_flows: null })),
      asset: (sym) => get().then((j) => (j.fund_flows && j.fund_flows.provider_symbol === sym ? j : { ...j, fund_flows: { ...j.fund_flows, symbol: displaySymbol(sym), provider_symbol: sym, days: [] } })) };
  }

  const clock = (json) => (state.source && typeof state.source.nowTs === 'function' ? state.source.nowTs(json) : Date.now());
  const state = { vm: null, selected: null, fundFlows: null, source: null, el: null };

  function paint() {
    if (!state.el) return;
    state.el.innerHTML = renderDashboard(state.vm, { selected: state.selected, fundFlows: state.fundFlows, fixture: state.source.kind === 'fixture' });
  }

  async function selectAsset(providerSymbol) {
    if (!state.vm) return;
    state.selected = providerSymbol;
    state.fundFlows = { symbol: providerSymbol, status: 'loading' };
    paint();
    try {
      const json = await state.source.asset(providerSymbol);
      if (state.selected !== providerSymbol) return;                    // a newer selection won
      const mapped = mapResponse(json, { nowTs: clock(json) });
      if (!mapped.ok) throw new Error(mapped.error);
      state.fundFlows = { symbol: providerSymbol, status: 'ok', data: mapped.vm.fund_flows };
    } catch (e) {
      if (state.selected !== providerSymbol) return;
      state.fundFlows = { symbol: providerSymbol, status: 'error', error: e && e.message ? e.message : String(e) };
    }
    paint();
  }

  async function load(el, { source, force = false } = {}) {
    state.el = el;
    if (state.vm && !force && state.source === source) { paint(); return; }
    state.source = source; state.vm = null; state.selected = null; state.fundFlows = null;
    if (source.kind === 'unavailable') { el.innerHTML = renderState('owner-access-required'); return; }
    el.innerHTML = renderState('loading');
    try {
      const json = await source.overview();
      const mapped = mapResponse(json, { nowTs: clock(json) });
      if (!mapped.ok) { el.innerHTML = renderState('error', mapped.error); return; }
      state.vm = mapped.vm;
      paint();
    } catch (e) { el.innerHTML = e && e.signin ? renderState('signin-required') : renderState('error', e && e.message ? e.message : String(e)); }
  }

  function bind(el) {
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-etf-select]');
      if (b) selectAsset(b.getAttribute('data-etf-select'));
    });
  }

  root.EtfFlows = { mapResponse, mapFundFlows, valueState, fmtUsdM, dayKind, isWeekend, displaySymbol, renderDashboard, renderState,
    renderHistory, renderFunds, load, bind, selectAsset, unavailableSource, fixtureSource, liveSource, OWNER_VIEW_URL, _state: state };
})(typeof window !== 'undefined' ? window : globalThis);
