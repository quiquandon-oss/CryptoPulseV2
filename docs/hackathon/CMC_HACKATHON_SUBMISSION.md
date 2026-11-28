# CryptoPulse Global Market Intelligence: CoinMarketCap API Hackathon Round 2

**Track:** AI Agents & Automation · **Deadline:** Wed 9 Dec 2026, 23:59 UTC (verified on the hackathon page) · **Status:** live in production since 2026-11-27 (Worker `pulseworker-v2`, PulseWorkerV2 #202/#207/#208; dashboard: https://quiquandon-oss.github.io/CryptoPulseV2/#market). Production smoke 39/39 PASS; ledger 19 credits = CMC counter delta 19. **Sentiment V3 (CMC as a model input) live since 2026-11-27 22:00 UTC** (PulseWorkerV2 #213, CryptoPulseV2 #75/#76; https://quiquandon-oss.github.io/CryptoPulseV2/#market/sentiment-v3).

Repos: `quiquandon-oss/CryptoPulseV2` (dashboard) and `quiquandon-oss/PulseWorkerV2` (Cloudflare Worker), both on `main`.
Backend design and audit: PulseWorkerV2 `docs/CMC_INTEGRATION_ARCHITECTURE.md` and `docs/CMC_INTEGRATION_AUDIT.md`.

## 1. One-paragraph description

CryptoPulse is an automated crypto research system: k-NN forecasts, TimesFM 2.5 and Chronos-2 price models, a sentiment engine and a
bounded GLM evidence agent, all audited against resolved outcomes. Until now it saw the market through **one trading venue**. The
CoinMarketCap integration gives it the **whole market**: total cap, BTC dominance, breadth across the top 100, concentration, an aggregated
cross-venue price and history. A Cloudflare Worker agent fetches CMC under hard credit ceilings, normalises and stores every observation with
provenance (hash, timestamps, versions), derives eight explainable market indicators and puts them **next to CryptoPulse's latest forecasts**.
For BTC, ETH and LINK it also cross-checks the **latest resolved 24 h k-NN forecast** (one window per asset) against CMC's aggregate price
over that same window. This is a spot check of whether the outcome was venue noise, not an evaluation of all forecasts and not an accuracy
measure. CMC explains the market; it does not silently change any model. Since owner decision OD-26 it also **feeds one model, openly**:
**Sentiment V3**, the Sentiment V2 model re-run at every V2 decision with seven CMC sources added under V2's own rules, compared with V2
prospectively under a protocol fixed before its first result (§2a). V1, V2, k-NN, TimesFM, Chronos and the V2 GLM are unchanged.

## 2. What CMC made possible (measured 2026-11-22)

| Question | Before (existing providers) | With CMC |
|---|---|---|
| Is the whole market up or down? | Not available (V1 has a normalised 0–100 "global" score only) | Total cap $2.08T, +0.84 % 24 h; −4.87 % over 7 days (daily history) |
| Is BTC leading or are alts? | Not available | Dominance 58.85 %, +0.08 pp; leadership "mixed" (BTC +0.91 % vs alt median +0.64 %) |
| How broad is the move? | Not available | 55 of 87 non-stablecoin top-100 assets up (63 %), median +0.64 % |
| Is the market concentrated? | Not available | Top 10 = 91.7 % of total cap |
| Is volatility rising? | Per-asset only | Market-cap realised vol 7 d / 30 d = ×1.10 (stable) |
| Is our price venue-specific? | One venue (Hyperliquid) | BTC $60,794.72 CMC vs $60,822.50 Hyperliquid: **+4.6 bps**; ETH +6.4 bps; LINK +5.5 bps |
| Was the last resolved forecast's outcome venue noise? | Not checkable | BTC window: CryptoPulse +3.53 %, CMC +3.49 % (**gap 0.05 pp**); ETH gap 0.00 pp; LINK gap 0.19 pp; same direction in all three |
| Crowd mood | V1 Fear & Greed sub-score (0–100, normalised) | CMC Fear & Greed 8 "Extreme fear", Altcoin Season 49/100, CMC100 118.27 |

### Existing provider vs CMC comparison

| Dimension | Existing CryptoPulse providers | CMC (Basic plan) |
|---|---|---|
| Coverage | BTC, ETH, LINK (+ portfolio assets) from Hyperliquid; research OI/funding/DVOL/USDT | ~8,000 active assets, global metrics, top-100 listing in one call |
| New indicators | — | total cap, dominance, breadth, large-vs-broad, concentration, co-movement, market volatility, regime, aggregate price, F&G, Altcoin Season, CMC100 |
| Overlap | Asset prices (Hyperliquid), Fear & Greed (V1 sub-score) | Same quantities, aggregated across venues; kept side by side, never merged |
| Missing in CMC (this plan) | — | gainers/losers endpoint (403/1006), funding/OI, DEX networks list (500 twice) |
| Freshness | Hyperliquid real time | global ~1–5 min; listings ~1 min; F&G hourly; CMC100 5 min |
| Cost | free | Basic 15,000 credits/month (Startup tier now on the key: 450,000); cold page = 17–19 credits, warm = 0; Worker ceilings 300/day, 9,000/month |
| Operational overhead | — | 1 module, 1 migration (2 tables), 1 secret, no cron, no new paid service |

**Not claimed:** no improvement in predictive accuracy. CMC is an input to **Sentiment V3 only**, as the separate, pre-registered, leakage-safe
experiment approved by the owner (OD-26, §2a); no other model reads it. One resolved window per asset is shown as an audit check, not as evidence.

## 2a. Sentiment V3: CMC as a model input (OD-26, live since 2026-11-27)

| | |
|---|---|
| What | The Sentiment V2 model (families, fresh/stale/missing rule, equal family weights, events, coverage, confidence) re-run at **every V2 decision**, same timestamp, plus 7 CMC sources |
| CMC sources | breadth 24 h and 7 d (fills `market_structure_breadth`, empty in V2), Fear & Greed, altcoin season and BTC dominance shift (new `market_rotation` family), total market cap 24 h and 7 d (new `global_market` family) |
| Point in time | only the snapshot fetched **at or before** the decision, ≤ 3 h old (daily history ≤ 36 h); a later snapshot raises an error; stale or missing data is excluded, never filled with 50 |
| Prediction | k-NN, TimesFM 2.5 and Chronos-2 readings (from their own measured accuracy) on top of V3 → a separate "V3 + forecasts & GLM" score |
| GLM | `glm-4.7-flash` returns only a direction, a strength and cited ids (strict schema); applied (±5 points max) only when it cites CMC **and** non-CMC evidence, never across 50, never in the V3 line itself |
| Agent schedule | Worker cron every non-tick hour: V3 decisions, then the CMC refresh through the same atomic credit ledger (~80 credits/day), V3 GLM within 400 of the 5,000 daily Neurons |
| Evaluation | prospective, pre-registered (PulseWorkerV2 `docs/SENTIMENT_V3_CMC.md`): V3 vs V2 hit rate (McNemar), Brier, per regime; **no conclusion before 100 resolved decisions** |

First production results (2026-11-27 19:00 → 2026-11-28 04:00 UTC, 8 decisions): all 7 CMC sources fresh at every decision; the first V3 read
51.28 vs V2 49.26 (+2.0): CMC breadth (63.8) and rotation (66.9) outweighed extreme fear (CMC Fear & Greed 9) and a falling total market cap
(global family 39.0). Latest at 04:00: V3 50.8 vs V2 48.0; V3 GLM applied DOWN/strong (−5.00 on the enhanced score only, 12 items cited, 23.8 Neurons).
CMC ledger reserved = actual, 0 unknown. Screenshots: `sv3-production-desktop.png`, `sv3-production-phone.png`.

## 3. CMC API endpoints used

| Endpoint | Use |
|---|---|
| `GET /v1/global-metrics/quotes/latest` | market cap, volume, dominance, regime |
| `GET /v1/cryptocurrency/listings/latest` (top 100) | breadth, movers, BTC/ETH/LINK quotes (no separate quotes call) |
| `GET /v1/global-metrics/quotes/historical` | chart (24H/7D/1M/Available (3M)), 7 d change, volatility |
| `GET /v2/cryptocurrency/quotes/historical` | BTC chart; cross-check of resolved forecast windows |
| `GET /v3/fear-and-greed/latest`, `GET /v1/altcoin-season-index/latest`, `GET /v3/index/cmc100-latest` | sentiment context |
| `GET /v1/key/info` | credit monitoring (0 credits) |

Sentiment V3 uses the same endpoints (global latest, top-100 listing, Fear & Greed, altcoin season, CMC100, global history 1M), refreshed hourly by the Worker cron through the same ledger.

## 4. Real API request code and response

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

What the Worker serves the dashboard (derived): PulseWorkerV2 `docs/cmc-evidence/live-run-2026-11-22-*.json`.

## 5. Limitations found

- Built and validated on **Basic** limits (15,000 credits, 50/min). Since 2026-11-24 the key reports the hackathon **Startup** tier (450,000 credits/month, 600/min); the Worker's own ceilings (300/day, 9,000/month) were deliberately left unchanged.
- `trending/gainers-losers` is not in the plan (403, code 1006). Movers are computed from the top-100 listing instead.
- `/v4/dex/networks/list` returned HTTP 500 twice. DEX data was not needed for BTC/ETH/LINK context.
- Symbol lookups are ambiguous (`symbol=BTC` returns 14 assets), so ids are used everywhere.
- `total_volume_24h_yesterday_percentage_change` read **−60 %** on a Sunday. It is shown as CMC reports it, with its source.
- The licence permits integrated use, not redistribution: responses are derived subsets with attribution, and no CMC logo is used.

## 6. Demo

- Video (23 s, live data via the real Worker code, re-recorded after the audit remediation): `docs/hackathon/cryptopulse-cmc-demo.mp4`
- Screenshots: `cmc-market-intelligence-desktop.png` (live), `-tablet.png` and `-phone.png` (recorded real data), `cmc-stale-state.png` (stored data past its TTL is labelled STALE, never LIVE), `cmc-degraded-state.png` (Worker down: the view degrades, the app keeps working)
- Sentiment V3 (live production data, 2026-11-28): `sv3-production-desktop.png`, `sv3-production-phone.png`; live at https://quiquandon-oss.github.io/CryptoPulseV2/#market/sentiment-v3
- Live: https://quiquandon-oss.github.io/CryptoPulseV2/#market (production Worker). Local reproduction: `CMC_API_KEY=… node scripts/cmc-demo-server.mjs` (PulseWorkerV2), serve CryptoPulseV2, route `/api/cmc/*` to it.

### 90-second demo script

1. (0–10 s) Market Intelligence tab: "CryptoPulse now sees the whole market, not one exchange." Point at LIVE chips.
2. (10–25 s) Tiles: market cap, dominance, volume, Fear & Greed.
3. (25–40 s) Chart 24H → 7D → Available (3M); regime card: "rule-based, no confidence figure", and how it is decided.
4. (40–60 s) Forecasts vs CMC: k-NN, TimesFM and Chronos side by side; last resolved window, CryptoPulse vs CMC return and gap.
5. (60–75 s) Asset vs market cards: relative performance and venue spread in bps.
6. (75–85 s) Data quality: provenance per dataset, credits vs ceilings; stop the Worker and show the degraded state.
7. (85–110 s) **Sentiment V3 tab**: "Same V2 model, now fed by CMC." V1/V2/V3 vs BTC chart; the breadth family V2 could not fill; the 7 CMC sources FRESH at the decision with snapshot hashes; GLM applied only with CMC + non-CMC evidence; "no accuracy claim before 100 resolved decisions".

## 7. X post draft (needs Olivier's account; ≤ 280 chars)

> CryptoPulse now sees the whole crypto market, not one exchange. A Cloudflare Worker agent pulls @CoinMarketCap data hourly under strict credit caps and feeds Sentiment V3: our V2 model plus market breadth, Fear & Greed and rotation, tested live against V2. #BuildwithCMC

## 8. DoraHacks submission checklist

| Item | Status |
|---|---|
| Public GitHub repository | Both repos exist; **confirm both are public** (Olivier) |
| Working demo / recording | Live: https://quiquandon-oss.github.io/CryptoPulseV2/#market · video and screenshots in `docs/hackathon/` |
| Explicit endpoint list | §3 |
| Visible request code and real response | §4 |
| What CMC made possible / limitations | §2, §5 |
| One track | AI Agents & Automation |
| X post with #BuildwithCMC | Draft §7: **Olivier to post** |
| DoraHacks entry with the X post URL | **Olivier to submit** |
| Credentials private | Key only as a Worker secret; never in code, logs, responses, screenshots or video (tests enforce it) |
| CMC attribution | "Data provided by CoinMarketCap.com" linked to coinmarketcap.com in the header and on every CMC section; non-endorsement statement; no CMC logo (Commercial Terms) |
| Abuse protection | Public routes (no login, OD-06): Cloudflare rate limiting per IP (30/min) and global (300/min), fail closed if missing; atomic D1 credit reservation (300/day, 9,000/month) is the hard cost guarantee |
| Licence check | Integrated, derived use with attribution; **public-route exposure to be reviewed by Olivier / counsel** |

## 9. Post-competition operating and cost plan

- Zero spend: Basic plan (free) 15,000 credits/month; Worker ceilings 300/day and 9,000/month enforced by an atomic D1 reservation before every CMC attempt (retries included), so concurrent Worker instances cannot overspend. Market Intelligence fetches only when viewed; Sentiment V3 refreshes 6 datasets per non-tick hour (~80 credits/day).
- Expected real use: Sentiment V3 ~80 credits/day plus a few views a day (20–100), i.e. ~3,000–5,500 credits/month, inside Basic's 15,000 after 9 December.
- The historical endpoints answered on this Basic key. If CMC withdraws them, those datasets show UNAVAILABLE and the chart, 7 d change and
  volatility degrade; latest data keeps working.
- Kill switch: `CMC_ENABLED = "0"` or delete the secret. Rollback of tables: `.ai/rollback/0034_cmc_market_intelligence.down.sql`.
- Enabled in production by owner decision (2026-11-23/27). Public-route exposure under the licence remains an item for Olivier / counsel.
