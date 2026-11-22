# Owner decision register — CryptoPulse V2

Owner: Olivier. Controlling specification: *CryptoPulseV2 Full Implementation Plan for Claude v2* (20 Nov 2026), plus the
owner's Phase 0/Phase 1 prompt (20 Nov 2026). Later entries supersede earlier conflicting ones. Do not reopen a recorded
decision as a blocker; change it only through a new owner entry.

| ID | Date | Decision | Source | Consequence for implementation |
|---|---|---|---|---|
| OD-01 | 2026-11-20 | **V1 is immutable.** No change to `sentiment-ff75`, its collection, source selection, calculations, weights, history, persistence, schedules, dependencies or behaviour. V2 uses V1 through existing read interfaces and existing capabilities only | Plan §0, §4; prompt §2.2 | Any V1 change is a hard stop. V1 tables stay read-only for V2. V2 never sends data to V1 write routes unless a later owner entry allows a specific one |
| OD-02 | 2026-11-20 | **Existing Sentiment V2 is preserved.** Baseline: PulseWorkerV2 `b640e3c` (#180), CryptoPulseV2 `bef750d` (#34), calc `sv2-1.1.0`. No rebuild, rewrite, re-platform or re-architecture; only minimal, additive, tested, reversible changes | Plan §0, §5; prompt §2.3 | The pre-GLM baseline stays separately visible and reproducible from the GLM-influenced final |
| OD-03 | 2026-11-20 | **GLM bounded influence stays as deployed** (#180): versioned contracts, cap 0.03 (hard max 0.10), no-flip, three kill switches, separate baseline/final, provenance ledger. No redesign or expansion | Prompt §2.4; mandate 2026-11-19 | A run counts as GLM-influenced only when `glm_runs`/`glm_adjustments` show it, not when config is on |
| OD-04 | 2026-11-20 | **Gemini follows verified V1 parity.** V1 uses Gemini for Narrative (`/gemini-outlook`), Trader Analysis (`/trader-analysis-gemini`) and Foufi Daily (`checkFoufiDigest`). Preserve those capabilities in V2; do not remove or replace them with GLM; no new Gemini role, key, schedule or GLM provider/fallback. Paused V2 Gemini jobs stay paused | Plan §0, §2.1, §9; prompt §2.5 | Supersedes the 19 Nov mandate's blanket Gemini exclusion and audit item G-13/D-4. Parity reuses V1 routes |
| OD-05 | 2026-11-20 | **No Forecasting Lab.** Forecasting is a Forecast tab inside Sentiment V2. TimesFM 2.5 and Chronos-2 stay on their GitHub Actions workflows | Plan §0, §6, §15.3 | The "Forecasting Lab" navigation entry is removed; its content moves into Sentiment V2 › Forecast |
| OD-06 | 2026-11-20 | **Temporary V1-equivalent security accepted.** V2 keeps the same access model as V1 during implementation. No Cloudflare Access, mandatory authentication or new login as a prerequisite. Portfolio is not blocked by the missing private boundary. Finish functionality first | Prompt §2.1 (explicit owner exception to plan §10.4 and §14) | Still forbidden: committing secrets or real personal transaction data, inventing or misusing credentials, changing V1, unrelated security changes. The exposure is recorded in `docs/security/POST_PRODUCTION_SECURITY_REVIEW.md` |
| OD-07 | 2026-11-20 | **Post-production security review is deferred, not cancelled.** A separate workstream after production readiness | Prompt §2.1 | The register is kept current with every V2 change that relies on OD-06 |
| OD-08 | 2026-11-20 | **Global chart standard.** Every applicable time-based visual offers 24H / 7D / 1M / All with **24H default**, plus full screen/exit. Static visuals get full screen only. The display range never changes retention, horizons, models or accounting periods | Plan §17.1, §24; prompt §4.3 | One shared implementation (Phase 1 §5) |
| OD-09 | 2026-11-20 | **Zero additional spend.** No paid API, search, market data, inference, GPU/hosting, subscription, storage/DB upgrade, paid Actions, plan or billing change. Workers AI only within verified free allocation and approved scope | Plan §15; prompt §6 | Uncertain quota or eligibility means degraded or deferred, never paid fallback |
| OD-10 | 2026-11-20 | **Existing production approval gate.** Backend deploys go through the GitHub `production` environment (required reviewer). Frontend deploys on merge to `main` (GitHub Pages) after the `Test` workflow | Repo workflows; prompt §5, §7 | "Deployed" is claimed only from deployed version and runtime evidence, never from a checkmark |
| OD-11 | 2026-11-20 | **Autonomous in-scope execution.** Claude may branch, PR, test, fix, merge and deploy in-scope work after the required checks pass. Escalate only for spend, V1 change, V2-engine change beyond additive integration, new credentials or access boundaries, destructive data change, unapproved production schedule change, frozen-protocol change, irreversible action or material ambiguity | Plan §20; prompt §9 | — |
| OD-12 | 2026-11-20 | **Comparison V1 threshold is a proposed convention only.** V1 score > 55 = UP, < 45 = DOWN, 45–55 = no call, used **only** inside the read-only Comparison and reported with sensitivity bands. Never production logic | Prompt §4.7 | Owner may confirm or replace the convention; until then it is labelled "proposed" in the UI |
| OD-13 | 2026-11-20 | **Portfolio value history opens on All.** Exception to OD-08 for this one chart; the 24H/7D/1M/All presets and full screen stay | Owner request (backend session, 2026-11-20) | `_pf.range` starts at `ALL`; every other chart keeps 24H |
| OD-14 | 2026-11-21 | **Portfolio-first navigation; Sentiment V1 and V2 apart; Learning & Audit retired from the frontend.** Areas: Portfolio (default) · Sentiment V1 (Overview, Trader Analysis) · Sentiment V2 (Overview, Forecast, Evidence / GLM, History & model) · Model Comparison · Research · Alerts · Settings. Placement follows code dependencies: the old Overview forecast and the Model Challenger run on PulseWorkerV2, so they are under V2; Trader Analysis calls V1's Gemini route, so it is under V1 | Owner request 2026-11-21 | Learning & Audit data, backend routes, records, PEV-1P/GLM-PE-1 and workflows are kept; only the frontend destination and its UI code are removed. Old links redirect. Supersedes the navigation part of OD-05/Phase 1 §2 |
| OD-15 | 2026-11-21 | **Portfolio projection with Sentiment V1 and V2, on a copy of the portfolio.** (1) Projections run on a second, separate portfolio that is a copy of the accounting ledger (own browser key, created/refreshed only by the owner's click); the accounting portfolio itself still never touches sentiment. (2) Holdings stay in the browser: only public history and prices are read, nothing personal is sent or stored server-side. (3) Binding rules hold (V1 read-only, no paid services, no Gemini, bounded reads). (4) Lines: Neutral, Sentiment V1, Sentiment V2 production `sentiment_score`, plus a fourth line for the V2 research `enhanced_score`. Full build mandate through deployment | Owner reply 2026-11-21 to the projection design (constraints 1–4) | Portfolio › Projection tab (`docs/PORTFOLIO_PROJECTION.md`). Research stage: shown as a model, not a forecast or advice; no claim that a sentiment line helps until the pre-declared walk-forward rule is met (≥ 30 independent windows, skill ≥ +2%). Amends the Portfolio row of contracts §1 |
| OD-16 | 2026-11-21 | **Projection shown on Holdings; Projection tab reordered.** (1) Projection tab: the copy card folds and moves to the bottom; (2) a portfolio value + projection chart (history, each line's median to 1 and 7 days, P10–P90 bars) opens the tab; (3) Holdings shows two tiles, projected value at 1 day and 7 days with V2 and V1 (whole portfolio: every held asset, HYPE and SOL included); (4) Holdings gets a copy of the BTC forecast-vs-actual chart (24 h) | Owner request 2026-11-21 (screenshots of Projection, Holdings, V2 › Price models) | The tiles read the projection copy (OD-15), never the accounting ledger, and say so with the copy date; hidden when one account is selected. The copy now also carries the V1 savings-interest series so the projected total starts from the Market value tile |
| OD-17 | 2026-11-21 | **Mobile design pass (audit phases 1–3, cosmetic only).** Readable, non-technical wording; collapsible tiles preferred. Charts are a locked black box (only their container spacing and the full-screen control's position change) | Owner mandate 2026-11-21 after the UI/UX audit | `docs/DESIGN_SYSTEM.md`. No functional change: same data, calls and calculations. Optional light mode not built (the locked charts are drawn for a dark background) |
| OD-18 | 2026-11-21 | **Audit review: implement and deploy all proposed adjustments** with the preferred option of each decision: (1) corrected k-NN core redone from PR #110 as a shadow (not served) version, promotion only by owner decision; (2) forecast family: one vote per model, below-50 % sources neutral unless clearly below chance; (3) GLM runs after baseline V2 and the collector, never deferring them; (4) a budget-skipped forecast is offered once more after the 00:00 UTC reset | Owner reply 2026-11-21 to the audit challenge report | Frontend: research score card (V2 › Forecast), list of every AI check (Evidence), model version and forecast id (Price models), simple-rule baselines on the same decisions (Comparison), backup reminder and password-protected backup (Portfolio), deploys gated by unit and mocked browser tests and limited to main. Telemetry (decision 5) still needed from the owner; the shadow core stays switched off until CPU is measured |
| OD-19 | 2026-11-21 | **Phone Holdings tiles redesigned** (owner screenshots): one tile per asset with an asset icon, quantity, value and paper P&L with its % of the invested amount, then price, average cost, invested and locked-in P&L in one row; a chevron expands the share of the holdings and the accounts holding the asset. Only these tiles change; the figures are the same as the desktop table, which is unchanged | Owner message 2026-11-21 with full mandate to implement and deploy | Below 400 px wide the bottom row becomes 2 × 2 and the P&L pill may wrap, so no value is cut off; covered by `tests/e2e/holdings-cards-smoke.cjs` (412 px, 360 px, desktop) |
| OD-20 | 2026-11-21 | **Settings: System health and usage panel** (monitoring only). Every function of CryptoPulseV2 / PulseWorkerV2 with an explicit LIVE / DELAYED / DOWN / DISABLED / UNKNOWN status from recorded evidence, last success and attempt, expected frequency, freshness, reason and source; filters by category and status. Usage cards: GitHub (public Actions API; billable minutes and allowance NOT AVAILABLE without an owner token), Cloudflare (D1 rows against the 2.5M collector stop, queries per run against 50, Worker requests/CPU once the read-only analytics token is set), GLM Neurons (actual, reserved, committed against 300). No control changes production | Owner message 2026-11-21 with full mandate to implement and deploy | Backend `GET /api/ops/health` (PulseWorkerV2, read-only, cached 5 min); frontend reads GitHub without a token (cached 30 min). Tests: `tests/ops-panel.test.mjs`, `tests/e2e/ops-panel-smoke.cjs` (desktop, phone, 360 px, failures) |
| OD-21 | 2026-11-22 | **GLM output: a finding with an invalid type is dropped, not fatal** (option 1). The 07:00 run of 2026-11-22 was rejected for one finding typed `market_data`. Such a finding is now dropped and recorded, never relabelled; every other output rule stays strict | Owner message 2026-11-22 with full mandate to implement and deploy | PulseWorkerV2 #193 (`glm-out-0.2`). Findings are explanation only; qualification, thresholds, the 0.03 cap and the 300-Neuron budget unchanged |
| OD-22 | 2026-11-22 | **D1 read reduction after the free-tier alert** (97 % of 5M rows on 2026-11-21): (1) shared edge cache for the cached read routes and 15-minute comparison caches; (2) the stage2 CI smoke serves Worker APIs from a recorded fixture instead of production; (3) indexes reviewed: not needed | Owner message 2026-11-22 ("Go", full mandate) | No prediction, V1 or schedule change. Data on the cached pages is at most 1 h old outside ticks (as before) and comparison figures at most 15 min old. Refresh the fixture with `SMOKE_API=record` |
| OD-23 | 2026-11-22 | **GLM: 5,000-Neuron budget and up to 10 analyses a day.** The owner considers it safe: if the allowance is exhausted only the GLM input stops; V2 decisions, predictions, TimesFM and Chronos continue. Supersedes the 300-Neuron internal budget and the 1,000 clamp | Owner message 2026-11-22 with full mandate to implement and deploy | PulseWorkerV2 #195: 07:00 + 02, 05, 10, 11, 14, 17, 19, 22, 23 UTC in one cron trigger; thresholds, 0.03 cap, no-flip and day-to-day persistence unchanged. GLM-PE-1 signals may now overlap; its analysis must group them |
| OD-24 | 2026-11-22 | **Market Pulse at the top of Portfolio › Holdings** (owner screenshot): V1 and V2 score, class, gauge and their own 24 h projected portfolio value; V1's Market Bottom; AI Proposal = mean of the V1 and V2 projections; USD/EUR display | Owner message 2026-11-22 with full mandate to implement and deploy | Reuses the projection model (pj-0.1, 1-day median, per asset, on the projection copy) and V1's own bottom score and stages (new read-only route `/api/market-pulse/bottom`, PulseWorkerV2). No confidence figure (none exists); no cycle indicator |
| OD-15 | 2026-11-21 | **Placement by model input, not by hosting.** The k-NN forecast engine and its Model Challenger run on PulseWorkerV2 but use V1 sentiment as input (BTC, LINK; ETH technicals only), so they move under Sentiment V1 (Forecast, History & model). Sentiment V2 keeps the V2 score, its evidence/GLM and the price-only models (TimesFM, Chronos). Model Comparison series are named "V1 sentiment", "Forecast (k-NN)" and "Forecast + GLM" | Owner request 2026-11-21 | Corrects OD-14's placement. No forecast uses the Sentiment V2 score yet, so its predictive value is not measured; building one would be a new model and needs an owner decision |

## Frozen items (changes need explicit owner approval)

- PEV-1P prospective window (from 2026-11-01; counts-only until the confirmatory analysis on 2027-05-01).
- GLM-PE-1 prospective evaluation protocol (PulseWorkerV2 `77c2bfb`, #175).
- V1 (OD-01). The `cryptopulse-v4` Worker and D1 (separate project).


## OD-18 — 2026-11-21: implementation mandate for the independent audit proposal

**Owner mandate:** Claude is authorised and instructed to implement the recommendations in
`CryptoPulseV2_audit_challenge_2026-11-21.md`, using the priority order and acceptance criteria in that report.
This is an implementation mandate, not a request for another review or a further decision round. Do not stop to ask
for approval on choices resolved below. Claude may branch, implement, test, open PRs, fix review findings, merge and
deploy under OD-10/OD-11 and the existing production approval gates.

The following choices are accepted as part of this mandate and supersede conflicting earlier implementation
assumptions or review comments:

1. **GLM isolation (P0-1):** run baseline V2 and the collector before optional GLM; GLM runs last and must never defer,
   block or reduce baseline V2/collector work. Remove the `glmTriggerRan` deferral. Apply a conservative D1 headroom
   guard before GLM; if insufficient, leave the forecast eligible for a later scan. A stale `started` run older than
   one hour is treated as failed/re-eligible. CPU telemetry should be collected, but lack of an Account Analytics
   token must not be used to postpone the baseline-isolation fix.
2. **D1 observability (P0-2):** add per-step query accounting and an alert for three consecutive non-tick hours
   without a V2 decision. Keep all queries bounded and preserve the existing shared invocation limit.
3. **Forecast trigger semantics (P1-1):** scan all eligible, unprocessed forecasts within the 36-hour freshness
   window, bounded to four per provider, oldest first. Each forecast retains its own trigger/ledger record and
   original ref/cutoff. Identical package hashes may share one inference; record the additional forecast as
   `duplicate_package` / `covered` with an explicit link to the inference that covered it. Do not describe a covered
   forecast as an independent inference. At most one model call per invocation; record budget skips in a batched
   write; forecasts that do not fit remain unmarked and eligible for the next hourly scan.
4. **Budget re-offer (P1-1):** a `skipped_budget` forecast may be offered once after the next 00:00 UTC reset if it
   remains within 36 hours. Do not automatically retry timeouts, invalid outputs or calls whose resource use may
   already have occurred. Preserve the original forecast cutoff and package inputs.
5. **Prediction integrity (P1-2):** redo stale PR #110 on current main as versioned `knn-core-v2-asof` /
   `fp-asof-v2`, shadow-first using existing variant machinery. Do not replace the served model automatically.
   Promotion requires a separate owner decision after prospective comparison; 30 days is a minimum observation
   period, not by itself a promotion criterion. Keep deployed prospective outcomes distinguishable from contaminated
   historical replay/backtest results.
6. **Forecast-family aggregation (P1-4):** count `model_original` and `model_calibrated` as one k-NN family vote,
   retain both underlying readings for diagnostics, and version the research aggregation. Implement the proposed
   mean of the two outputs initially. For a source below 50% accuracy, treat it as neutral (50) unless its Wilson
   upper confidence bound is below 50%; only then may it contribute as a reversed vote. Keep the production V2
   baseline untouched.
7. **Frontend release gate (P1-3):** gate Pages deployment on tests, restrict manual deployment to main, and add
   the three mandatory Playwright smoke suites specified in the audit. The owner must configure the GitHub Pages
   environment branch policy if the repository permissions do not permit Claude to do so.
8. **Transparency and methodology (P2):** implement the research score card in Sentiment V2, forecast revision/ref/
   cutoff details, bounded read-only GLM run history and its UI, accurate schedule wording, trigger ref in package
   headers, and the Comparison improvements. Keep Comparison read-only. Report episode rates only after at least
   20 eligible episodes; use matched-pair metrics, naive baselines, failure rate and effective sample size.
9. **Operations and optional debt (P3):** implement the portfolio backup reminder/encrypted export only if it remains
   local and introduces no server-side personal data; fetch the Chronos ledger once per invocation; add the
   forecast-trigger uniqueness constraint if it is safe and additive.

**Unchanged hard constraints:** V1 remains immutable; no paid services or budget increase; GLM remains within the
existing conservative internal budget and verified free allocation only; TimesFM/Chronos remain in their existing
GitHub Actions workflows; PEV-1P and GLM-PE-1 frozen protocols remain untouched; no automatic model promotion,
retraining or trading; portfolio data stays local; no destructive data changes. Any proposed deviation from these
constraints is outside this mandate and requires a new owner decision.

**Execution order:** P0-2 and documentation/wording work may start immediately; P0-1 is the first runtime priority;
then P1-1, P1-2, P1-3 and P1-4, followed by P2 and P3 in the audit's dependency order. Workstreams may run in parallel
where the audit says they are independent. Every change must have regression tests, CI evidence, PR review and
deployment/runtime verification. Keep changes additive, bounded and reversible.

**Source:** independent audit challenge dated 2026-11-21, especially §§3–6. This entry is the controlling owner
decision if the report and older handoff notes conflict.
