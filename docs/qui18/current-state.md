# QUI-18 current-state review

Date: 5 Dec 2026. Source: live site https://quiquandon-oss.github.io/CryptoPulseV2/ at `main` b7e2e29.
The captures were made with Chromium at 320 px, 390 px (phone) and 1280 px (desktop). Each screen was loaded
with a cache-busting query.

Captures (first part of each screen, in this order: Portfolio Holdings, Transactions, Planning, Projection,
V1 Overview, V1 Forecast, V1 History, V1 Trader, Compare, Market context, Sentiment V3, Research, Alerts, Settings):

- `captures/current-320.png`
- `captures/current-390.png`
- `captures/current-1280.png`

## 1. Summary

- **Style.** Every area outside Sentiment V2 still uses the pre-Aurora style. It has cyan (#22D3EE) selected
  states, square-cornered segmented tabs, flat dark cards and a full-width bottom bar. Sentiment V2 uses Aurora:
  the gradient #A78BFA → #60A5FA → #34D399, glass cards and the floating pill bar. The app has two visual
  languages today.
- **Layout health.** No screen scrolls horizontally at 320, 390 or 1280 px (`scrollWidth` = viewport width on all
  42 captures).
- **Navigation.** The phone bar is Portfolio | V1 | V2 | Compare | More (+ the current area when it is not
  primary). On V2 it changes to the V2 pill bar. D4 replaces it with Portfolio | Sentiment V2 | Market | More.
- **Errors.** No JavaScript page error on any screen. The console errors come from network requests (section 4).

## 2. Area inventory

| Area / tab | Main content | Data source | Phone height (390 px) |
|---|---|---|---|
| Portfolio · Holdings | accounts, positions, empty state "Your portfolio is empty" | browser storage; prices | 1 screen (empty) |
| Portfolio · Transactions | ledger, import, V1 backup check | browser storage; **V1 Worker `/txs-backup`**; V1 page | 2 screens |
| Portfolio · Planning | planning inputs | browser storage | 1 screen (empty) |
| Portfolio · Projection | projection copy, value by sentiment chart | separate ledger copy; V1/V2 sentiment | 2 screens |
| Sentiment V1 · Overview | V1 score, regime, Foufi | **V1 Worker `/foufi-latest`** | 1.5 screens |
| Sentiment V1 · Forecast | k-NN forecast cards (BTC/LINK/ETH, 12 h/24 h), similar days, Model Challenger | PulseWorkerV2 (inputs are V1 sentiment) | 3.3 screens |
| Sentiment V1 · History | history, lab | PulseWorkerV2 / V1 history | 3 screens |
| Sentiment V1 · Trader | Trader Analysis | **V1 Worker `/trader-analysis-gemini`** | 1 screen |
| Model Comparison | "Does the forecast engine beat V1?", BTC/ETH/LINK verdicts, simple-rule baselines, accuracy summary with 95 % CI | PulseWorkerV2 comparison rows | 3.7 screens |
| Market · Market context | fear/greed gauge, market lean, BTC vs market chart, totals, dominance | CoinMarketCap via PulseWorkerV2 | 4 screens |
| Market · Sentiment V3 | V3 (V2 model with CMC sources) | PulseWorkerV2 | 4 screens |
| Research | goals, detectors, experiment register, past simulations, accuracy by market mood | PulseWorkerV2, research JSON on GitHub | 1.9 screens |
| Alerts | V2 production health chain, D1 read budget, V1 market alerts | PulseWorkerV2; **V1 Worker `/alert-configs`, `/alert-log`** | 1.7 screens |
| Settings | system health (45 functions), status filters, per-function list | PulseWorkerV2; GitHub workflow files | **7.6 screens** |

## 3. V1 usage map (input to the V1 menu removal)

The frontend calls the V1 Worker (`V1_WORKER_URL` = `sentiment-ff75`) from five functions:

| Function | Endpoint | Area after QUI-18 | Consequence |
|---|---|---|---|
| `loadFoufi` | `/foufi-latest` | V1 Overview (removed) | Not needed after the removal, unless Olivier wants Foufi kept. |
| `pfV1Check`, `pfImportFromV1` | `/txs-backup` (+ V1 page on GitHub) | **Portfolio** | **Portfolio keeps depending on the V1 Worker.** |
| `pfRunNarrative` | `/gemini-outlook` | **Portfolio** | Same. |
| Alerts loader | `/alert-configs`, `/alert-log` | **Alerts** ("V1 market alerts") | **Alerts keeps depending on the V1 Worker.** |
| Trader | `/trader-analysis-gemini` | Research · Trader (D1) | Kept, with the "V1 input" label. |

**Finding F1.** Removing the V1 *menu* does not remove the V1 *backend dependency*. Portfolio and Alerts still call
the V1 Worker. This is in line with the scope (no backend change). The V1 Worker must stay in service. The
Overview screen of V1 (Foufi) is the only V1 view with no new home under D1–D3. **Question for Olivier: drop the
V1 Overview / Foufi screen, or keep Foufi as a Research card?**

## 4. Console errors seen

| Screen | Request | Cause | Action |
|---|---|---|---|
| Settings | 10 × 404 on `raw.githubusercontent.com/.../.github/workflows/*.yml` and `dynamic/pages/pages-build-deployment` | The ops panel reads workflow files that are no longer on `main` (deleted or dynamic workflows). | **F2, pre-existing.** The fix changes which files the panel requests, so it is a loader change, not display only. Proposed as a separate small PR in QUI-18 with ChatGPT review. |
| V1 Overview, Alerts | `sentiment-ff75…/foufi-latest`, `/alert-configs`, `/alert-log` failed | The capture container's network does not allow this host. | Not a site defect. To confirm in a normal browser. |
| V1 Forecast, Settings | one 403 "rate limit exceeded" | GitHub raw/API rate limit during 42 fast loads. | Not a site defect. |

## 5. Design gaps against Aurora (per area)

- **Shell.** Header and phone bar are pre-Aurora outside V2. The phone bar is full width, not the pill. The
  More sheet lists areas in the old style. The header text "Sentiment V2" wraps at 320 px (carried over from
  QUI-17).
- **Portfolio.** Four tabs overflow at 320 px ("1 more section — swipe or tap"). The empty states are good but
  use the cyan buttons. Projection has a long settings block before the chart.
- **Model Comparison.** Dense text before the first result. The verdict cards (V1 BETTER / NO CLEAR WINNER) are
  the key information but appear in the second screen. The accuracy summary uses three similar stacked cards.
  No chart: D2 asks for graph improvements on the existing data (verdict per asset, accuracy with CI,
  simple-rule baselines).
- **Market.** A good gauge and chart, but four screens long on a phone. Tiles do not follow the Aurora tile
  style.
- **Research.** Long detector lists with many status chips. Collapsed sections are good. After D1 and D2 it
  becomes the home for 4 more screens, so it needs tabs and a clear "V1 input" label.
- **Alerts.** Mixes V2 production health with V1 market alerts. Status chips (DEGRADED, STALE, HEALTHY) are
  readable but in the old style.
- **Settings.** 7.6 phone screens. 45 function rows in one list. Needs a summary-first layout with the list
  collapsed by status.

## 6. Proposed PR sequence (unchanged from the issue, refined)

1. **Test gate.** The e2e smoke scripts exit non-zero on a FAIL line (carried over from QUI-17).
2. **Shell and navigation.** Aurora header and the D4 pill bar for all areas. Fix the 320 px header wrap.
   No area content change.
3. **Research restructure.** Research tabs: Experiments, Model Comparison, k-NN Forecast, Model Challenger,
   Trader, with the "V1 input" label. Move the views and keep their loaders byte-identical. Then the V1 menu
   removal and the D3 legacy routes.
4. **Model Comparison graphs** (D2), after Olivier approves the graph mockup.
5. **Portfolio** (4 tabs).
6. **Market** (2 tabs).
7. **Alerts and Settings** (+ F2 as a separate commit or PR).

Each PR: mockup approved first; captures vs mockup at 320 / 390 / 1280; unit tests and smoke with 0 FAIL lines;
ChatGPT review; §16 merge; live check recorded on QUI-18.
