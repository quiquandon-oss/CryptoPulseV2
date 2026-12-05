# QUI-18 PR 5b — Portfolio › Capital, Planning, Projection details

Approved source: `docs/qui18/mockups/portfolio.html` at `861e2bcf30a833eb668489a463afd95cd5ba6f2d` (mockup 2, Olivier P2–P5).
Handoff: ChatGPT ee1eb17e (branch `chatgpt/qui18-pr5b-implementation-handoff`), challenged in Claude b6b31b69.
Base: `main` at `67d6a1b` (PR 5a).

## What changes (display only)

| Area | Change |
|---|---|
| Tabs | Holdings · Capital · Planning. The Projection tab is removed. |
| Routes | `#portfolio/transactions` → `#portfolio/capital`; `#portfolio/projection` → `#portfolio/holdings`, which also opens Projection details. Exact keys only (no prefix redirect). |
| Projection details | The complete projection markup (every ID unchanged, each once) sits in a collapsed disclosure on Holdings. Opening it calls the unchanged `renderProjection()`. Its controls get 44 px targets. V2 is blue (`PJ_COLORS.v2` #60A5FA), V1 amber. |
| Capital | Imports on top; "More import and export" (exports, ECB rates, V1 imports marked V1 input); total capital deployed; By coin / All · date order; cash card; accounts and transfers collapsed; "+ Add" opens the existing form as a sheet. |
| Planning | Plan a purchase first; break-even per coin with V1's chances; scenarios as bars against the cost basis; narrative collapsed last. |

The panel ID `#pf-transactions` is kept behind the `capital` route: the import, backup, form and fold handlers use it.

## Figures and their sources (no new calculation)

| Figure | Source |
|---|---|
| Capital totals, coin cards | `pfCompute` totals and positions (+ savings interest, as on Holdings). Missing = "—", never $0. |
| Rows, groups, "N buys" | `pfLedgerView` / `pfActiveBuys` (new pure display helpers): every row kept; a reversal joins its row's group; active buys exclude reversed buys and reversal rows. |
| Reverse | The existing confirmation and `pfAppend({ type: 'reversal', … })`. A reversed row has no second Reverse. |
| Add | The existing form fields and `pfSubmitTx`. |
| Planner | `pfDryPowder`. Break-even move after = `(r.newAvg / price − 1) × 100`, same text as "Move needed" (`pfBeMoveText`). |
| Break-even chances | `breakEvenTable` (five horizons, V1 model). The unchanged `renderPfBreakEvenProb` table (σ, μ, portfolio row) is under a disclosure. |
| Scenarios | `pfScenario` for −50, −25, 0, +25, +50, +100. Portfolio break-even only when cost and value are complete. Null P&L = "—". Short amounts on phones only; exact values in `title` and `aria-label`. |

Protected loaders and calculations are byte-identical to `67d6a1b` (checked by function hash): `pfLoad`, `pfCompute`, `pfAppend`,
`pfValidateTx`, `pfImportFile`, `pfImportStatement`, `pfReadXlsx`, `pfSubmitTx`, `pfSubmitTransfer`, `pfSubmitAccount`, `pfExport`,
`pfDryPowder`, `breakEvenTable`, `renderPfBreakEvenProb`, `pfScenario`, `beSigma`, `beProba`, `loadBeHistory`, `pfRunNarrative`,
`pfDailyHistory`, `pfValueSeries`, `pjLoadCopy`, `pjCopyNow`, `pjLoad`, `pjModels`, `pjTileModel`, `pjChartSeries`, `pjEvaluate`,
`renderProjection`, `renderPjChart`, `loadPortfolio`, `mpLoad`. No Worker, D1, secret, API or stored-format change.

## Evidence (synthetic data only)

- `mockup-vs-pr5b-{capital,planning}-{320,390,1280}.png`: the approved mockup (left) and the implementation (right).
- `captures/{state}-{320,390,1280}.png`, states: `cap-coin` (LINK open), `cap-all`, `cap-add` (sheet, BTC preselected),
  `cap-empty`, `plan` (BTC, all cash), `plan-error` (prices unavailable), `pj-closed`, `pj-open`, `pj-nocopy`.
- Every capture was checked: no horizontal overflow, no clipped figure, every visible control at least 44 px, no text under
  10 px, 0 page errors. (Full-page captures show the sticky tab bar and bottom navigation where the viewport stopped.)
