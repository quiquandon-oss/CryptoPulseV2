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

## Open points (dashed tiles, "Proposal Pn")
Mapped from the current V2 tabs. Each needs an owner decision.

| | Current V2 tab | Proposal |
|---|---|---|
| P1 | Overview (3-panel sentiment chart, AI annotation, evidence list, sources) | one sentiment tile; full chart and sources under Details |
| P2 | Forecast (Sentiment V2 evaluation, 9 sections) | one track-record tile; rest under Details |
| P3 | Price models (6 tables) | one scoreboard (TimesFM, Chronos-2, persistence); rest under Details |
| P4 | Technical (4 charts, readings, GLM learning) | 4 readings; charts behind "Show charts" |
| P5 | Decisions (30-row history) | remove, or last 3 only |
| P6 | V2 Challenger (QUI-11, frozen) | one status tile (display only; protocol untouched) |

## Option C
The Decision screen applies QUI-13 decision C: raw p_up exactly 0 or 1 is replaced by calibrated_p_up, and the replacement is stated.
