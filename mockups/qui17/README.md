# QUI-17 design mockup: "Ledger"

A standalone mockup. It does not change the live app (`index.html`).

- Open `index.html` in a browser. Query options: `?s=decision|forecast|audit`, `?theme=ink` (dark).
- Data: `snapshot.js`, a read-only copy of production Worker GET responses (BTC 24 h, 4 Dec 2026 18:01 UTC tick).
- `screenshots/`: iPhone 13 (390 px) full-page captures, light (paper) and dark (ink), plus the current V2 overview for comparison.

## Direction

An editorial research journal instead of the current dark dashboard: paper and ink, hairline rules instead of cards, a serif numeral for the answer, mono for data. Three levels (QUI-16 agreed IA): 01 Decision, 02 Forecast, 03 Learning & Audit; everything else under More.

## TimesFM chart preservation

The chart keeps its own dark panel and the same Chart.js configuration as `renderFlMain`: series (BTC actual, TimesFM 2.5, Chronos-2, Chronos-2 q10–q90, Actual at target), colours, stroke widths, dash pattern, origin circles, forecast diamonds, axes and tooltip format. Only the surrounding page changes.

## Option C

The Decision screen shows the QUI-13 owner decision C: raw p_up of exactly 0 or 1 is replaced by calibrated_p_up and the replacement is stated. The Worker change for C is a separate PR in PulseWorkerV2.
