# Beginner view of Market Intelligence and Sentiment V3 (OD-27, 2026-11-28)

**Why.** The Market Intelligence and Sentiment V3 screens were written for analysts: dense tables, jargon ("pp", "×0.59", "CMC100",
"breadth", "families") and one line chart. A crypto beginner could not tell, in ten seconds, whether the market was fearful, whether
Bitcoin was beating the market, or whether the models agreed. The page now opens in **Simple** mode: a CoinMarketCap-style card stack in
plain English, with graphs and side-by-side comparisons. **Detailed** shows the previous expert sections unchanged. The choice is kept in
the browser only (`localStorage['cpv2_mkt_mode']`, default Simple).

**No new data.** The beginner layer renders what the detailed view already loads (`/api/cmc/*`, `/api/sentiment-v3/*`); it adds no request,
no polling, no write and no backend change. A missing number is shown as unavailable (never 0, never a default mood). Attribution
("Data provided by CoinMarketCap.com"), the independence disclaimer and "no accuracy claim" stay on screen in Simple mode.

## Market (Market context tab)
| Card | What a beginner sees | Source |
|---|---|---|
| Mood | Five-zone gauge, face, "Extreme fear / Fear / Neutral / Greed / Extreme greed" and one sentence | CMC Fear & Greed |
| Market lean | Cautious / Mixed / Confident on a three-step bar | CMC regime (rule-based) |
| Bitcoin vs the whole market | Two lines indexed to 100 at the start of the range, with their end values | CMC history (market cap, BTC price) |
| Tiles | Total crypto value + sparkline; Bitcoin's share as a ring ("$59 of every $100"); trading activity vs the day before as two bars; coins up vs down as a green/red bar | CMC overview, breadth |
| Season | Bitcoin season ↔ altcoin season scale | CMC Altcoin Season Index |
| Biggest moves | Gainers / losers as horizontal bars | CMC top 100 |
| Do the forecasts agree? | k-NN, TimesFM, Chronos-2 as UP / DOWN cards and one verdict sentence, with Bitcoin's own 24 h move | CryptoPulse forecasts |
| Quick guide | Four short answers for newcomers | static |

## Sentiment V3
| Card | What a beginner sees | Source |
|---|---|---|
| Where does V3 stand? | Headline ("Sentiment V3 reads bearish (37 out of 100)"), a 0–100 ruler with V1, V2 and V3 pins on one scale, and "what did CoinMarketCap data change?" in words | V3 latest, V1 history |
| Over time | V1, V2 and V3 as three lines over coloured mood bands, with range buttons | V3 comparison |
| How much can you trust it? | Confidence and data-coverage rings, seven CMC source dots (fresh = green) | V3 latest |
| What pushes sentiment up or down? | One bar per topic centred on neutral (50); topics where CMC data was added are marked "+CMC" | V3 families |
| Forecast models | Arrows per model; the AI judge (GLM) in one sentence | V3 forecast |
| BTC: TimesFM & Chronos-2 vs actual (kept from Detailed) | The same chart as Portfolio › Holdings: BTC actual and live price, each 24 h forecast from its start to its target, the Chronos-2 q10–q90 range and the actual price at the target; direction tiles per model, with the age of the last forecast when none is recent | `/research/timesfm-recent`, Chronos-2 ledger, Hyperliquid |

**Simple never removes a chart (owner, 2026-11-29).** Simple hides the expert tables and formulas only. A chart section marked
`mk-keep` stays in both modes; the BTC TimesFM / Chronos-2 chart is the first. Its legend is built from what is drawn: each series
with its count in the selected period, or "(none)" dimmed, and it sits under the chart. In full screen every chart now fills the
screen down to the bottom with its time axis and legend visible; notes and side tiles step aside while it is open.

Every card has a collapsed "What does this mean?" explanation. Zone cuts are the Sentiment V2 cuts (25 / 45 / 55 / 75). Labels and the
mood sentences are a presentation convention, not a validated threshold, and no claim is made that V3 is more accurate than V2.

## Tests
`tests/beginner-view.test.mjs` (view models: zones, line geometry, forecast agreement, Market and V3 models from the recorded
fixtures, missing-data and error states) and `tests/e2e/beginner-view-smoke.cjs` (390 px and 360 px phones: content, graphs, switch,
no overflow, degraded states, no direct CoinMarketCap call). The existing CMC and V3 smokes run in Detailed mode.
