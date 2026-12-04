# QUI-17 design mockups: three modern directions

Standalone page. It does not change the live app (`index.html`).

- Open `index.html`. Query: `?style=aurora|bento|pro` and `?s=decision|forecast|audit`. A switcher sits at the bottom of each screen.
- Data: `snapshot.js`, a read-only copy of production Worker GET responses (BTC 24 h, tick 4 Dec 2026 18:01 UTC, prediction #2038).
- `screenshots/`: iPhone 13 (390 px). `<style>-<screen>.png` = full page; `<style>-first-screen.png` = what the phone shows on opening. `before-current-v2-overview.png` = today's app.

## Directions

| | Look | Feel |
|---|---|---|
| A · Aurora | dark, violet/blue/green aurora gradients, frosted glass cards, gradient final tile and active tab | modern crypto / fintech app |
| B · Bento | light grey page, white rounded tiles in a bento grid, indigo accent, soft shadows | clean consumer app (Apple / Revolut-like) |
| C · Pro | near-black, 1 px borders, small radius, indigo accent, no glow | precise pro tool (Linear / Vercel-like) |

All three share: a gauge hero (0–100, DOWN to UP), a baseline → GLM → final chain, regime chips, model calls, a floating bottom tab bar with three levels (Decision, Forecast, Learning; More for the rest, QUI-16 agreed IA).

## TimesFM chart preservation

Same Chart.js configuration as `renderFlMain` in every style: series, colours, strokes, dashes, origin circles, forecast diamonds, Chronos-2 band, axes, tooltip. It keeps its own dark panel; only the frame radius follows the style.

## Option C

The Decision screen applies QUI-13 decision C: raw p_up exactly 0 or 1 is replaced by calibrated_p_up, and the replacement is stated.
