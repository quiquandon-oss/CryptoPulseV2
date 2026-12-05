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
  assert.match(html, /NO SIGNAL — no directional view\. This is not bearish or bullish\./);
  assert.match(html, /The evidence interpretation is not a price forecast/);
  assert.match(html, /served V2 probability, model weights or thresholds/);
});

test('Forecast scorecard uses persisted resolved outcomes and warns about unmatched cohorts', () => {
  assert.match(html, /status==='resolved'.*correctField/);
  assert.match(html, /Descriptive, not a head-to-head ranking/);
  assert.match(html, /95% interval/);
  assert.match(html, /Last-tick persistence/);
});

test('Technical context does not describe ATR as a symmetric forecast range', () => {
  assert.match(html, /Average true range share, not a symmetric forecast range/);
  assert.match(html, /Technical readings are context, not proof of a reversal/);
  assert.match(html, /\['trend','Trend'\],\['macd','MACD'\],\['momentum','Momentum'\],\['bb','%B'\]/);
  assert.match(html, /Bollinger %B: position within the band/);
});
