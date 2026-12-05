import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('QUI-17 Aurora Forecast is a separate second-level V2 view', () => {
  assert.match(html, /key: 'aurora-forecast', label: 'Forecast'.*views: \['aur-forecast'\]/);
  assert.match(html, /id="view-aur-forecast"/);
  assert.match(html, /if \(on\('aur-forecast'\)\) loadAuroraForecast\(force\)/);
});

test('Forecast reuses the established TimesFM/Chronos renderer and does not replace its data', () => {
  assert.match(html, /renderFlMain\(now,24,\{chart:'afChart'.*period:_aurForecast\.period\}\)/);
  assert.match(html, /Live BTC \(cyan, Hyperliquid/);
  assert.match(html, /Chronos-2 q10–q90/);
  assert.match(html, /Actual at target/);
  assert.match(html, /id="afTargets"/);
  assert.match(html, /aurForecastNow/);
});

test('Forecast separates GLM evidence from numerical price forecasts', () => {
  assert.match(html, /NO SIGNAL — no directional view\. This is not bullish or bearish\./);
  assert.match(html, /This evidence interpretation is separate from the numerical price forecasts/);
  assert.match(html, /served V2 probability, model weights or thresholds/);
});

test('P3 scoreboard uses resolved persisted samples and explicitly avoids head-to-head claims', () => {
  assert.match(html, /status==='resolved'/);
  assert.match(html, /Not a head-to-head ranking/);
  assert.match(html, /different origins and sample sizes/);
  assert.match(html, /Persistence/);
  assert.match(html, /Last 10 resolved forecasts per model/);
});

test('P1 sentiment restores the V1/V2 24-hour line and 45/55 zones with Details', () => {
  assert.match(html, /Market sentiment · V1 \/ V2 · last 24 h/);
  assert.match(html, /y\(55\)/);
  assert.match(html, /y\(45\)/);
  assert.match(html, /Details · hourly readings and source notes/);
});

test('P4 technical panel shows four readings and the four existing chart views', () => {
  assert.match(html, /RSI 14/);
  assert.match(html, /MACD histogram/);
  assert.match(html, /Bollinger %B/);
  assert.match(html, /ATR 14/);
  assert.match(html, /\['trend','Trend'\],\['macd','MACD'\],\['momentum','Momentum'\],\['bb','%B'\]/);
  assert.doesNotMatch(html, /<summary>Show charts<\/summary>/);
});

test('Forecast chart retains interactive legend and right-side price axis', () => {
  assert.match(html, /af-legend-btn/);
  assert.match(html, /chart\.setDatasetVisibility/);
  assert.match(html, /chart\.config\.options\.scales\.y\.position='right'/);
  assert.match(html, /tooltip/);
});

test('Technical context does not describe ATR as a symmetric forecast range', () => {
  assert.match(html, /ATR is average true range, not a symmetric forecast range/);
  assert.match(html, /indicators are context and may be correlated/);
  assert.match(html, /\['trend','Trend'\],\['macd','MACD'\],\['momentum','Momentum'\],\['bb','%B'\]/);
  assert.match(html, /Bollinger %B: position within the band/);
});

// Regression guards (Claude verification of PR #91): the screen threw at load because the loader was missing, and the
// now-line plugin was pushed into chart.config.plugins (read-only after creation in Chart.js), which also threw.
test('qui17 forecast: loader defined, plugin registered, live refresh keeps the Aurora renderer', () => {
  const src = html;
  assert.match(src, /function loadAuroraForecast\(force\)/);
  assert.doesNotMatch(src, /chart\.config\.plugins\.push/);
  assert.match(src, /Chart\.register\(\{id:'aurForecastNow'/);
  assert.doesNotMatch(src, /includes\('aur-forecast'\) && _fl\.data\) renderFlMain\(/);
});
