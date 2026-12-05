# QUI-18 PR 5b — implementation handoff for Claude

**Base:** `main` at `67d6a1bcdefa48213461c8e967e770b3b28c739a` (PR #97 / PR 5a merged)  
**Visual source of truth:** `docs/qui18/mockups/portfolio.html` at `861e2bcf30a833eb668489a463afd95cd5ba6f2d`, mockup 2  
**Scope:** Portfolio Capital + Planning + remove visible Projection tab + move Projection details under Holdings + route aliases.  
**This branch is a handoff branch, not a production-ready PR.** Do not merge it. Claude must implement the remaining integration, run tests and provide screenshots before requesting review.

## 1. Non-negotiable boundaries

- Match mockup 2. Do not invent a new layout, menu, data card, chart, or interaction.
- Visible Portfolio tabs are exactly **Holdings · Capital · Planning**.
- “Transactions” is renamed **Capital**; phone label is **Capital** (not “Ledger”).
- Projection is not a visible tab. Existing projection functionality remains reachable only through a collapsed **Projection details** disclosure on Holdings.
- Preserve all current calculation, loader, model, API, local-storage and import/export contracts. No Worker, D1, secret or backend changes.
- Reuse the current portfolio ledger and its existing functions. Do not create a second ledger, parser, storage key, import flow or planner formula.
- Keep the mockup's synthetic values out of production rendering.
- Keep PR 5b separate from PR 5a. No merge or deploy is authorised by this handoff.

## 2. Source inspection completed

The current `main` implementation was inspected at the base SHA above.

Relevant existing functions and contracts:
- `pfLoad()`, `pfCompute()`, `pfAppend()`, `pfValidateTx()`
- `pfImportFile()`, `pfImportStatement()`, `pfReadXlsx()`
- `pfSubmitTx()`, `pfSubmitTransfer()`, `pfSubmitAccount()`
- `renderPfTransactions(m)`, `renderPfPlanning(m)`
- `pfDryPowder()`, `breakEvenTable()`, `renderPfBreakEvenProb()`, `pfScenario()`
- `pjLoadCopy()`, `pjCopyNow()`, `pjLoad()`, `pjModels()`, `renderProjection()`

Current Portfolio area definition is in `index.html` under `var AREAS`. It currently has keys `holdings`, `transactions`, `planning`, `projection`. The current legacy route map is `LEGACY_ROUTES`; `resolveRoute()` canonicalises routes. `renderPortfolio()` currently toggles `pf-holdings`, `pf-transactions`, `pf-planning`, and `pf-projection`.

The approved mockup's route model already records the owner's decision:
```js
const TABS = [
  ['holdings', 'Holdings', 'Holdings'],
  ['capital', 'Capital', 'Capital'],
  ['planning', 'Planning', 'Planning']
];
const ALIAS = { transactions: 'capital', projection: 'holdings' };
```
Use the equivalent in the production route resolver, not the mockup's query-string router.

## 3. Exact route/navigation implementation

Update the Portfolio entry in `AREAS` to exactly these tabs:
```js
{ key: 'portfolio', label: 'Portfolio', icon: 'account_balance_wallet', tabs: [
  { key: 'holdings', label: 'Holdings', views: ['portfolio'] },
  { key: 'capital', label: 'Capital', views: ['portfolio'] },
  { key: 'planning', label: 'Planning', views: ['portfolio'] }
] },
```

Add explicit aliases to `LEGACY_ROUTES`:
```js
'portfolio/transactions': 'portfolio/capital',
'portfolio/projection': 'portfolio/holdings',
```

Do not add a broad `portfolio/*` redirect. Preserve query/hash handling and direct-load/refresh behaviour. Test both aliases from a cold load and after in-app navigation. The canonical URLs must become `#portfolio/capital` and `#portfolio/holdings` respectively.

In `renderPortfolio()`:
- Use the canonical tab key `capital` for the Capital view.
- Keep the existing transaction renderer as the ledger/data action source.
- Do not call `renderProjection()` as a replacement for Holdings or as a separate route.
- The visible tab loop must contain only `holdings`, `capital`, and `planning`.

## 4. Projection relocation — preserve the existing implementation

Move the complete current `<div id="pf-projection">` content into the Holdings container, after the approved Holdings content, inside:
```html
<details id="pfProjectionDetails" class="pfa-more">
  <summary>Projection details</summary>
  <!-- move the existing complete pf-projection content here -->
</details>
```

Keep every existing projection DOM ID and control ID unique. Do not duplicate the projection content. Keep:
- `pjChart`, `pjChartPresets`, `pjChartNote`, `pjChartEmpty`
- `pjHorizonBtns`, `pjAnswer`, `pjTable`, `pjNotes`, `pjEval`
- the complete “How the projection works” disclosure
- `pjCopyCard`, `pjCopyBtn`, `pjCopyNote`

The existing `renderProjection()` function, copy key, projection loader, model calculations, series, evaluation and explanatory text are immutable in this PR. Do not delete, rename, recalculate or simplify them.

Replace the Holdings “Projection details” link that currently calls `goRoute('portfolio/projection')` with an in-page disclosure action. It must open `#pfProjectionDetails`, scroll it into view, and call `renderProjection()` after the disclosure is open. Also bind the disclosure's native `toggle` event so a user opening it directly gets the same render. Avoid repeated expensive renders while it remains open; re-render on an explicit refresh or when the existing portfolio/projection state is refreshed.

When the legacy `#portfolio/projection` route is loaded, route it to Holdings and open the Projection details disclosure after the Holdings DOM exists. This is the only special legacy-route behaviour; the visible tab remains Holdings.

Do not change `loadPortfolio()`, `pjLoad()`, `pjModels()`, `pjTileModel()`, the projection copy or its stored format.

## 5. Capital — implement the approved mockup using existing state/actions

Rename the current `pf-transactions` wrapper to `pf-capital` (or keep the ID only if a documented compatibility need exists; visible routing must use `capital`). Preserve the existing form and action element IDs so current handlers and imports continue to work.

Implement the approved Capital hierarchy:
1. Import and backup actions at the top: existing CSV/XLSX statement import and JSON backup restore.
2. Coin-grouped cards. One card per asset with **Invested**, **Now worth**, and **Gain/loss**. Each disclosure shows that asset's complete ledger history.
3. **All · date order** list/table, newest first, containing every transaction type and every reversal.
4. Accounts and transfers under a collapsed disclosure, reusing current account and transfer forms.
5. Existing transaction add/reverse actions; do not introduce new persistence or mutation semantics.

Implementation details:
- Derive coin cards from `m.positions` / `pfCompute()`; use the already computed `costUsd`, `valueUsd`, and `unrealizedUsd`. Unknown/incomplete values display as “—” or the existing explicit incomplete state, never zero.
- Group ledger rows from `pfLoad().txs` by normalised asset. Keep reversal rows in the group and in All history.
- Determine reversed transactions from the existing reversal records. A reversed transaction is visibly marked and has no second Reverse action. A reversal row remains visible.
- Keep the existing append-only reversal path. Never edit or delete a ledger row.
- The active-buy count excludes reversal rows and buys that have been reversed.
- Do not hide deposits, withdrawals, transfers, rewards, fees or reversal rows from All history.
- Reuse existing CSV/XLSX/JSON handlers and current import validation. Keep V1 import/export under the mockup's collapsed “More import and export” group if it exists in the current markup.
- Add a per-coin “+ Add” action that opens the existing transaction form with the asset preselected. Use `pfSubmitTx()` and existing validation.
- Keep phone targets at least 44 px. No horizontal overflow at 320 or 390 px.

## 6. Planning — presentation only; existing formulas are authoritative

Match mockup 2's section order and visual hierarchy:
1. **Plan a purchase** first, with asset, amount and quick amount chips; show before/after average cost, move needed, added quantity and cost basis.
2. **Break-even per coin**, including the existing probability block.
3. **Scenarios**, using the existing scenario outputs.

Use only:
- `pfDryPowder(position, amountUsd, priceUsd)`
- `breakEvenTable(positions, history)`
- `renderPfBreakEvenProb()`
- `pfScenario(positions, pct)`

Preserve the five existing probability horizons and the exact V1 probability values. Mark the probability model visibly as **V1 input**. Keep the existing σ/μ information in the footnote. Keep the scenario set exactly **−50%, −25%, 0%, +25%, +50%, +100%**.

For the “move needed after purchase” value, reuse the existing planner result and current price:
`(r.newAvg / p.price - 1) * 100`
Use the same sign and rounding as the existing “Move needed” column. Show “—” if the price or average is unknown. Do not create a second formula.

For scenario P&L, use `pfScenario()` outputs. If `pnlUsd` is null, show “—”, not zero. Shorten labels on phones only; preserve exact values in accessible labels/tooltips.

No new model, data fetch, formula, calibration, horizon, or stored value is permitted.

## 7. Required tests

Add tests to the existing test suite (and browser smoke where appropriate):
- `#portfolio/transactions` resolves to `#portfolio/capital`.
- `#portfolio/projection` resolves to `#portfolio/holdings` and opens the Projection details disclosure.
- Visible Portfolio navigation has exactly three tabs: Holdings, Capital, Planning.
- Projection content is present once, under the collapsed Holdings disclosure; no visible Projection tab remains.
- All existing projection IDs exist exactly once and projection rendering/copy still work.
- Capital groups ledger rows by asset but preserves every row in All history, including transfers, fees, rewards and reversals.
- A reversed buy is excluded from active-buy count and cannot be reversed twice; reversal row remains visible.
- CSV, XLSX, JSON backup restore and V1 import still use the existing handlers.
- Planning scenario percentages are exactly `[-50, -25, 0, 25, 50, 100]`.
- The five break-even horizons and existing V1 probabilities are unchanged.
- Missing price / incomplete cost / null P&L render as unavailable, never as zero.
- Run `node --test tests/*.test.mjs` and every `tests/e2e/*.cjs` smoke. A smoke script must exit non-zero if any FAIL line is printed.

## 8. Required evidence and review gates

- Capture mockup-vs-implementation at **320, 390 and desktop** for Capital and Planning.
- Capture the Holdings Projection details disclosure closed and open, including the no-copy state and populated state where test data permits.
- Verify no horizontal overflow, clipped labels, sticky-header/bottom-bar overlap, console errors, or targets below 44 px.
- Use deterministic synthetic test data only. Do not place sample values from the mockup into production.
- Verify byte-identical hashes for all protected calculation/loader functions against the PR 5b base `main`. At minimum: `pfCompute`, `pfDryPowder`, `breakEvenTable`, `renderPfBreakEvenProb`, `pfScenario`, `pjLoad`, `pjModels`, `pjTileModel`, `pjChartSeries`, `pjEval` (use the actual function names present in the file).
- Return the PR head SHA, test output, screenshots, changed-file list and explicit statement that no backend/Worker/D1/storage format changed.
- ChatGPT must independently review the exact PR head. Olivier's merge decision remains separate. Do not merge or deploy from this handoff.

## 9. Claude execution order

1. Read this handoff and approved mockup 2 at the exact source SHA.
2. Implement the structural route and Projection relocation first.
3. Implement Capital using the existing ledger and handlers.
4. Implement Planning presentation using existing calculations.
5. Add unit and browser regression tests.
6. Capture evidence at 320 / 390 / desktop.
7. Open PR 5b against `main`, then post the exact head and evidence to QUI-18 for independent review.

**Handoff is complete only when the implementation PR exists and the checks/evidence above are attached.**
