# QUI-17 design mockup: Aurora (owner choice, 4 Dec 2026)

Standalone page. It does not change the live app (`index.html`).

- Open `index.html`. Query: `?s=decision|forecast|audit`.
- Data: `snapshot.js`, a read-only copy of production Worker GET responses (BTC 24 h, 4 Dec 2026 ~19:00 UTC).
- `screenshots/`: iPhone 13 (390 px). `aurora-<screen>.png` = full page; `aurora-<screen>-first-screen.png` = what the phone shows on opening. `before-current-v2-overview.png` = today's app.

## Owner decisions applied
1. Style: A · Aurora (dark, aurora gradients, frosted glass cards).
2. TimesFM-style chart kept (same series, colours, dashes, markers, Chronos band, tooltip) with improvements:
   - "now" line and a shaded future zone;
   - current price and the next model targets shown above the chart;
   - price axis on the right, in $k;
   - legend chips that hide or show a series on tap, each with the model's hit rate for the period;
   - right / wrong shown in the tooltip.
3. Evidence: no history. One tile with the latest AI evidence check (status, the model's own words, limitations, the three inputs, effect on the forecast) and a plain-language explanation of the trend.

## Owner decisions P1–P6 (4 Dec, ~20:15 UTC)

| | Current V2 tab | Decision | In the mockup |
|---|---|---|---|
| P1 | Overview | OK | one sentiment tile (V2/V1 24 h line, 45/55 zones); full chart, AI note and sources under Details |
| P2 | Sentiment V2 Forecast | OK | one track-record tile; the rest under Details |
| P3 | Price models | scoreboard + the new TimesFM graph | scoreboard directly under the improved chart; tables under Details |
| P4 | Technical | improve the chart | one panel, 4 views (Trend, MACD, Momentum, %B) = the 4 live charts; Bollinger band shaded, MACD bars red/green, zones shaded, a plain caption per view |
| P5 | Decisions | OK (remove) | no decisions history |
| P6 | V2 Challenger (QUI-11) | OK, keep the graph and improve it | status tile + improved chart: BTC 1 h over V2 score, 45/55 zones shaded, 12 h windows striped, current window boxed, T0 marked; display only, protocol untouched |

## Option C
The Decision screen applies QUI-13 decision C: raw p_up exactly 0 or 1 is replaced by calibrated_p_up, and the replacement is stated.
