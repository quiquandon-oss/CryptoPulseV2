# QUI-18 PR 5a — Portfolio › Holdings (Aurora)

Implements the Holdings tab of approved mockup 2 (`docs/qui18/mockups/portfolio.html` at 861e2bc), as agreed by
ChatGPT (QUI-18 comment 7a20b977). PR 5b (Capital, Planning, Projection tab removal, route aliases) is separate.

## Commits
1. **P1-b data path** (separate commit): `pfDailyHistory` also returns `costUsd` and `costComplete` per day.
   Exact diff: [`p1b-data-path.diff`](p1b-data-path.diff). Tests: `tests/qui18-portfolio.test.mjs` (existing fields
   unchanged; complete / incomplete cost basis; reversal). Cross-check: 200 random ledgers, 8,107 daily rows, 0
   differences in `ts`, `totalUsd`, `complete`, `source` against `origin/main`.
2. **Holdings display**: hero (value, gain / loss, price state, KPIs, value chart with the invested line and the 7-day
   P10–P90 cone, Neutral · V2 · V1 toggles, projection summary), backup note, your coins (one row per coin), market
   signals (V2, V1, market bottom, AI proposal), BTC forecast vs actual collapsed. Display only: all loaders and
   calculations are byte-identical (`pfLoad`, `pfCompute`, `pfValueSeries`, `pjLoad`, `pjModels`, `pjModel`,
   `pjChartSeries`, `pjTileModel`, `mpLoad`, `mpProjection`, `mpAverage`, `mpBottomModel`, `breakEvenTable`, …).

## Evidence
- `mockup-vs-pr5a-{320,390,1280}.png`: approved mockup next to the implementation.
- `captures/holdings-<state>-<width>.png`: states ok, v1 (V1 line on), nocopy, error, loading, empty, account (one
  account selected) at 320, 390 and 1280 px. Synthetic data only (the mockup's ledger). Checks on every capture: no
  horizontal overflow, no clipped figure, every control ≥ 44 px, no text under 10 px, 0 page errors.

## Expected differences from the mockup in PR 5a
- The tab row still has four tabs; the Projection tab and "Projection details" move in PR 5b. The projection summary
  links to the Projection tab until then.
- The method notes (value history, average-cost method) keep the app's standard "More" clamp.
