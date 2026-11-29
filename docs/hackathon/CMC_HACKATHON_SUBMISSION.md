# CryptoPulse Global Market Intelligence: CoinMarketCap API Hackathon Round 2

**Track:** AI Agents & Automation · **Deadline:** Wed 9 Dec 2026, 23:59 UTC (verified on the hackathon page) · **DoraHacks:** build `dorahacks.io/build/51639` (draft, not yet submitted to Round 2) · **Updated:** 2026-11-29 · **Status:** CMC Market Intelligence and the CMC-augmented Sentiment V3 are live in production. Dashboard: https://quiquandon-oss.github.io/CryptoPulseV2/#market. Production CMC smoke: 39/39 PASS (2026-11-27); the Worker credit ledger reconciled exactly with the CMC account counter for that release test (19 reserved = 19 actual; account counter +19).

Repos: `quiquandon-oss/CryptoPulseV2` (dashboard) and `quiquandon-oss/PulseWorkerV2` (Cloudflare Worker), both on `main`.
Backend design and audit: PulseWorkerV2 `docs/CMC_INTEGRATION_ARCHITECTURE.md`, `docs/CMC_INTEGRATION_AUDIT.md` and `docs/SENTIMENT_V3_CMC.md`.

## 0. What is new for this hackathon, and what existed before

CryptoPulse existed before Round 2 (repository started 2026-08-01; it was **not** submitted to Round 1). **Everything that uses
CoinMarketCap was built during Round 2**, which opened on 18 Nov 2026: the first CMC commits are 22 Nov 2026
(PulseWorkerV2 `d6f2331`, CryptoPulseV2 `8da01d8`). Nothing below the line "new" used CMC before that date.

| New, built for Round 2 (22–29 Nov 2026) | Where |
|---|---|
| Isolated CMC client: atomic credit reservation, fail-closed ledger, rate limits, strict host allowlist, data minimisation, D1 snapshots (migration 0034) | PulseWorkerV2 PRs #202, #207, #208, #212 |
| Market Intelligence tab: global market cap, dominance, top-100 breadth, concentration, volatility, regime, Fear & Greed, Altcoin Season, CMC100, aggregated quotes, attribution | CryptoPulseV2 PRs #73, #79 |
| **Sentiment V3**: the V2 model run at the same decisions with seven point-in-time CMC sources, two new families, bounded V3-only GLM (migration 0035) | PulseWorkerV2 PRs #213, #215; CryptoPulseV2 PRs #75, #76 |
| Beginner view (Simple / Detailed) of Market Intelligence and Sentiment V3; BTC TimesFM / Chronos-2 forecast-vs-actual chart kept in Simple, data-driven legend | CryptoPulseV2 PRs #80, #81 |

| Existed before (not part of this entry, only used as context) |
|---|
| Sentiment V1 and V2, the k-NN prediction engine, TimesFM 2.5 and Chronos-2 research forecasts, the V2 GLM evidence layer, Portfolio, Hyperliquid prices |

## 1. One-paragraph description

CryptoPulse is an automated crypto research system combining k-NN predictions, TimesFM 2.5 and Chronos-2 price forecasts, independent sentiment engines, and bounded GLM evidence analysis, with outcomes and provenance retained for evaluation. CoinMarketCap adds the whole-market view that a single trading venue cannot provide: global market capitalisation and volume, BTC dominance, breadth across the top 100, concentration, cross-market price history and crowd indicators. A Cloudflare Worker fetches and normalises CMC data under atomic credit ceilings, stores timestamped, hashed snapshots, and derives explainable market indicators for the dashboard. Those same point-in-time CMC observations now also power **Sentiment V3**, a separate research-stage extension of Sentiment V2. V3 compares the existing V2 sentiment families with additional CMC market breadth, Fear & Greed, Altcoin Season, BTC dominance shift and total-market-cap movement; it also displays the k-NN, TimesFM and Chronos forecast family and a separately bounded V3-only GLM judgement. V1 and V2 remain unchanged, and V3 does not feed production predictions, selection or calibration.

## 2. What CMC made possible

| Question | Before (existing providers) | With CMC |
|---|---|---|
| Is the whole market up or down? | Not available as raw, timestamped global metrics (V1 has a normalised 0–100 "global" score only) | Total market cap, volume and 24 h / historical market-cap movement |
| Is BTC leading or are alts? | Not available as global dominance and cross-market comparison | BTC/ETH dominance and dominance change; relative BTC vs alt-market leadership |
| How broad is the move? | No top-100 cross-market breadth measure | Advancers/decliners across the CMC top 100, excluding stablecoins |
| Is the market concentrated? | Not available | Top-10 share of total market capitalisation |
| Is volatility rising? | Per-asset volatility only | Market-cap realised-volatility trend (7 d vs 30 d) |
| Is our price venue-specific? | One venue (Hyperliquid) | CMC aggregated quotes and history alongside the existing venue, with spread and provenance |
| What is crowd / market-rotation context? | V1's own normalised sub-scores | CMC Fear & Greed, Altcoin Season and CMC100 |
| Can global market data be tested as a sentiment input? | No CMC-derived model input | Sentiment V3 adds seven point-in-time CMC readings to the existing V2 source/family structure, without changing V1 or V2 |

### Existing provider vs CMC comparison

| Dimension | Existing CryptoPulse providers | CMC |
|---|---|---|
| Coverage | BTC, ETH and LINK from Hyperliquid; research OI/funding/DVOL/USDT; sentiment and evidence sources | Global market metrics, top-100 listing, global history and crowd/rotation indices |
| New indicators | Per-asset technicals, sentiment and prediction outputs | Total cap, dominance, breadth, large-vs-broad, concentration, co-movement, market volatility, descriptive regime, aggregate prices, F&G, Altcoin Season, CMC100 |
| Overlap | Asset prices and some sentiment concepts | Aggregated cross-market equivalents; kept separately with source and timestamp |
| Missing in CMC (this integration) | — | Dedicated gainers/losers endpoint unavailable on the plan; funding/OI and DEX network data not used |
| Freshness | Hyperliquid near real time; source-specific sentiment freshness | Latest global/listing data refreshed on bounded TTLs; F&G and Altcoin Season on slower TTLs; history separately bounded |
| Cost controls | Existing free providers and model workflows | Startup-tier account entitlement, but CryptoPulse's own atomic limits remain 300 credits/day and 9,000/month |
| Operational design | Existing prediction and sentiment services | CMC client + normalisation + snapshots + rate limiting; additive migrations 0034 (CMC snapshots/ledger) and 0035 (V3 results); scheduled refresh uses existing cron capacity; no new paid service |

**What is and is not claimed:** CMC has made global market structure observable and has enabled a pre-registered experiment on whether those observations add value to sentiment. We do **not** claim that CMC or V3 has improved predictive accuracy. The dashboard's current V3 readings are live research outputs, not proof of skill. The prospective comparison requires at least 100 aligned decisions with resolved 24 h outcomes before any conclusion, and at least 30 per regime before a regime-level claim.

## 3. Sentiment V3 — CMC-augmented research model (live)

V3 is the existing Sentiment V2 calculation run at the same stored decision timestamps, with additional CMC sources. It is not a replacement or rewrite of V2.

- **Version:** `sv3-cmc-0.1`; V3-only GLM judgement: `sv3-glm-0.1`.
- **Scope:** BTC 24 h decisions in the current implementation.
- **Inputs added from CMC:** top-100 breadth (24 h and 7 d), Fear & Greed, Altcoin Season, BTC-dominance shift, total market-cap movement (24 h and 7 d).
- **Point-in-time rule:** each CMC snapshot must have been fetched at or before the V2 decision timestamp. A later snapshot is rejected; stale, missing or insufficient sources are excluded and never imputed.
- **Scoring:** V2's family/composite rules are reused. CMC introduces two additional families, `market_rotation` and `global_market`. CMC regime, concentration, co-movement and volatility indicators are retained as context, not silently treated as validated predictors.
- **Forecast research:** k-NN, TimesFM 2.5 and Chronos-2 remain individually visible and are combined using the existing V2 forecast-family research rules. Missing forecasts remain missing.
- **V3 GLM:** a separate, strictly validated GLM judgement can adjust only the research-stage `enhanced_score`, by at most ±5 points, only when it cites both CMC and non-CMC evidence, for a bounded six-hour window, and never across 50. It does not modify the V3 baseline sentiment score or V2's GLM path.
- **Isolation:** V3 writes only to `sentiment_v3_results` (migration 0035) and reads CMC snapshots; V1 and V2 records and production prediction/selection/calibration paths remain unchanged. V3 runs in the separate scheduled invocation, not in the hourly V2 chain or prediction tick.

### Live production observation (2026-11-29, decision 07:00 UTC)

The read-only production endpoint `GET /api/sentiment-v3/latest` returned state `ok` with **27 stored V3 results** since the
first production decision (2026-11-27 19:00 UTC). Latest decision:

| Field | Latest observed value |
|---|---:|
| V3 baseline sentiment | 49.86 (neutral) |
| Matched V2 sentiment | 52 |
| Evidence coverage | 0.595 |
| CMC source readings | 7 of 7 fresh: breadth 24 h 17.2, breadth 7 d 65.5, Fear & Greed 9, Altcoin Season 61, dominance shift 48.73, market cap 24 h 44.77, 7 d 59.36 |
| Forecast research enhanced score | 47.94 |
| V3 GLM research adjustment | −1.67 points (DOWN / weak), applied |

At that decision TimesFM 2.5 and Chronos-2 were shown as **missing** (their daily GitHub runs had not fired since 27 Nov; they
were re-run on 29 Nov 07:45 UTC and are fresh again from the next decision). Missing inputs stay missing, never filled. These
are live research observations, not accuracy results; no claim is made from the V2/V3 difference.

Previous observation (2026-11-28, decision 04:00 UTC): 8 results, V3 50.75 vs V2 48.02, GLM −5 (DOWN / strong).

The pre-registered evaluation starts with the first production V3 result. It is prospective only: no retrospective parameter tuning during the window. Minimum sample: **100 aligned V2/V3 decisions with resolved 24 h outcomes** before a conclusion; **30 per regime** before a regime-level claim. Until then, V3 is labelled research-stage and no improvement claim is permitted.

## 4. CMC API endpoints used

| Endpoint | Use |
|---|---|
| `GET /v1/global-metrics/quotes/latest` | market cap, volume, dominance and global context |
| `GET /v1/cryptocurrency/listings/latest` (top 100) | breadth, movers and BTC/ETH/LINK quotes |
| `GET /v1/global-metrics/quotes/historical` | market-cap chart, 7 d movement and volatility context |
| `GET /v2/cryptocurrency/quotes/historical` | BTC history and resolved-window cross-check |
| `GET /v3/fear-and-greed/latest` | Fear & Greed source |
| `GET /v1/altcoin-season-index/latest` | Altcoin Season source |
| `GET /v3/index/cmc100-latest` | CMC100 context |
| `GET /v1/key/info` | account credit monitoring (0 credits) |

## 5. Real API request code and response

Request (PulseWorkerV2 `cmc/client.js`; the key comes from the Worker secret and only ever travels in this header):

```js
const r = await fetch('https://pro-api.coinmarketcap.com/v1/global-metrics/quotes/latest', {
  method: 'GET', signal: AbortSignal.timeout(8000),
  headers: { 'X-CMC_PRO_API_KEY': env.CMC_API_KEY, Accept: 'application/json' },
});
```

Response excerpt (real, 2026-11-22T14:30:47Z, trimmed; full trimmed copy: PulseWorkerV2 `tests/fixtures/cmc/global_latest.json`):

```json
{ "status": { "timestamp": "2026-11-22T14:30:47.865Z", "error_code": 0, "credit_count": 1 },
  "data": { "btc_dominance": 58.794504525382, "btc_dominance_yesterday": 58.75676943,
            "active_cryptocurrencies": 7939, "last_updated": "2026-11-22T14:28:59.999Z",
            "quote": { "USD": { "total_market_cap": 2072654156765.59, "total_volume_24h": 62826917801.97,
                                "total_market_cap_yesterday_percentage_change": 0.48843454 } } } }
```

The Worker serves normalised/derived data rather than the raw CMC response envelope. Sentiment V3 records the CMC snapshot hash, fetch timestamp and age for each reading.

## 6. Where the API got in the way, limitations and safeguards

Where the API got in the way:
- Symbols are ambiguous ("BTC" matched several assets and one historical request was refused), so every request uses stable CMC ids.
- Intraday history (5-minute and hourly) is limited to the last month on the plan; daily history goes back years. Intraday
  research windows are therefore built forward from the live snapshots rather than backfilled.
- `trending/gainers-losers` is not on the plan (movers are computed from the top-100 listing); `/v4/dex/networks/list` returned HTTP 500.

Limitations and safeguards:

- The account key currently reports the hackathon **Startup** tier (450,000 credits/month, 600 requests/min). CryptoPulse deliberately enforces much lower internal ceilings: 300 credits/day and 9,000/month. No plan upgrade or additional spend is required for this design.
- CMC mappings into the 0–100 V3 scale are hypotheses fixed before the first result, not validated thresholds.
- V3 currently covers BTC 24 h only. It does not claim ETH/LINK V3 coverage.
- The V3 GLM judgement is distinct from V2's GLM influence. It has its own 400-Neuron/day sub-cap within the shared 5,000-Neuron/day GLM ceiling.
- The licence supports integrated use, not standalone redistribution: CMC data is displayed as derived indicators with attribution; no CMC logo is used. Public route exposure remains a licensing/access-control consideration for owner review.

## 7. Demo

- **Live dashboard:** https://quiquandon-oss.github.io/CryptoPulseV2/#market
- **Sentiment V3 screenshots (live production data, 2026-11-28, decision 04:00 UTC):** `docs/hackathon/sv3-production-desktop.png`, `docs/hackathon/sv3-production-phone.png` (direct link: https://quiquandon-oss.github.io/CryptoPulseV2/#market/sentiment-v3)
- Open **Market Intelligence** for the whole-market CMC view, then the **Sentiment V3** section/sub-tab for the V2 vs V3 comparison, CMC sources at the decision, forecast family and V3-only GLM research result.
- Both tabs open in **Simple** mode (plain English, gauges, comparison charts, "What does this mean?" on every card) for
  newcomers; **Detailed** shows every table, formula and provenance field. Sentiment V3 keeps the BTC TimesFM / Chronos-2
  forecast-vs-actual chart in both modes, with a legend that counts what is drawn and a full-screen view.
- Backend evidence: PulseWorkerV2 `docs/SENTIMENT_V3_CMC.md`, `docs/CMC_PRODUCTION_RELEASE_REPORT.md`.
- Read-only live endpoints:
  - `/api/cmc/status`
  - `/api/cmc/market`
  - `/api/sentiment-v3/latest`
  - `/api/sentiment-v3/comparison?period=all`

### 90-second demo script

1. (0–15 s) Market Intelligence: "CryptoPulse now sees the whole market, not just one exchange." Show global market cap, dominance, breadth and Fear & Greed.
2. (15–30 s) Explain the CMC provenance, freshness labels, attribution and credit ceilings.
3. (30–55 s) Open Sentiment V3: show the V2 baseline and V3 score at the same decision timestamp, then the seven CMC readings and their snapshot ages.
4. (55–75 s) Show k-NN, TimesFM and Chronos as separate forecast-family readings; explain that disagreement and missing data remain visible.
5. (75–90 s) Show the V3-only GLM research adjustment and the prospective evaluation gate. State clearly: eight stored results are an operational start, not evidence of improved accuracy.

## 8. X post draft (≤ 280 characters; owner posts from their account)

> CryptoPulse now sees the whole crypto market with @CoinMarketCap—and tests whether that context adds value to sentiment. Sentiment V3 combines point-in-time CMC breadth, dominance and market mood with existing evidence and forecasts. Research only; no accuracy claims yet. #BuildwithCMC

## 9. DoraHacks submission checklist

| Item | Status |
|---|---|
| DoraHacks build linked to Round 2 | Build 51639 exists as a draft but is **not** submitted to the hackathon: owner clicks "Submit Build" on the Round 2 page |
| Build fields to update | Tags (only "AI" today), description (use §0–§1), track, demo video, X post URL, website, endpoints (§4), API proof (§5), "made possible / got in the way" (§2, §6) |
| Public GitHub repositories | Both repositories are public; add both links to the build (only CryptoPulseV2 is listed today) |
| Working demo / recording | Live dashboard: https://quiquandon-oss.github.io/CryptoPulseV2/#market; update the demo recording to include Sentiment V3 |
| Explicit CMC endpoint list | §4 |
| Visible request code and real response | §5 |
| What CMC made possible / limitations | §2 and §6 |
| Sentiment V3 and point-in-time CMC use | §3 |
| One track | AI Agents & Automation |
| X post with #BuildwithCMC | Updated draft §8; owner to post |
| DoraHacks entry with X post URL | Owner to submit/update |
| Credentials private | CMC key is a Worker secret; never include it in code, logs, responses, screenshots or video |
| CMC attribution | "Data provided by CoinMarketCap.com" linked to coinmarketcap.com; non-endorsement statement; no CMC logo |
| Abuse and cost protection | Per-IP and global Cloudflare rate limits; atomic D1 reservation and internal daily/monthly credit ceilings |
| Licence review | Integrated derived use with attribution; public-route exposure remains for owner/legal review |

## 10. Post-competition operating and cost plan

- Zero additional spend: the account's Startup entitlement is not treated as permission to increase usage. Internal CMC ceilings remain 300 credits/day and 9,000/month, enforced by atomic D1 reservation before every attempt, including retries.
- V3 refreshes the six required CMC datasets through the existing cached/ledger-controlled client in the scheduled V3 cycle. The design estimate is approximately 80–120 credits/day; actual usage must be monitored against the Worker ledger.
- On 2026-11-28 at 08:35 UTC, the live Worker ledger showed 28 credits reserved and 28 actual for the day, zero unknown, errors or rate limits. This is a point-in-time operational observation, not a daily forecast.
- Warm cache reads cost no additional upstream credits. If CMC data is unavailable or stale, V3 marks the affected source accordingly and excludes it rather than imputing a value.
- Kill switches: `CMC_ENABLED = "0"` stops CMC; `SV3_ENABLED = "0"` stops V3 and its CMC refresh; `SV3_GLM_ENABLED = "0"` stops only V3 GLM. Rollback migration: `.ai/rollback/0035_sentiment_v3_results.down.sql` (after disabling V3).
