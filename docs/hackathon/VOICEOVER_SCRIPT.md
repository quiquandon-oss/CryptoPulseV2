# Voice-over script: cryptopulse-cmc-demo-v3.mp4 (1:54)

Timed to the caption changes detected in the video. Used for `cryptopulse-cmc-demo-v3-voice.mp4`: local Piper TTS, voice `en_US-lessac-high`, natural speed, loudness −16 LUFS; the picture is unchanged. About 150 words per minute; each line fits its slot with a short pause. Pronounce "k-NN" as "K-N-N" and "CMC" as "C-M-C".

| # | Start | On screen | Narration |
|---|---|---|---|
| 1 | 0:03.6 | Whole crypto market, not one exchange | CryptoPulse now sees the whole crypto market, not just one exchange. |
| 2 | 0:09.7 | Market mood, activity, breadth | Live CoinMarketCap data shows market mood, trading activity, breadth, Bitcoin versus altcoin season, and the biggest moves. |
| 3 | 0:18.8 | Provenance and cost control | The browser never calls CoinMarketCap. A Cloudflare Worker caches, hashes and timestamps each snapshot, under hard ceilings of three hundred credits a day. |
| 4 | 0:30.6 | Sentiment V3 | Sentiment V3 asks one question: does whole-market context add value to sentiment? V2 and V3 are scored at the same stored decision. Today V3 reads bearish, twenty-nine out of a hundred, three points above V2. |
| 5 | 0:44.6 | V1, V2 and V3 over time | The history uses stored observations only. Gaps stay gaps, and V1, V2 and production predictions are unchanged. |
| 6 | 0:52.8 | Detailed view: CMC readings | The detailed view lists the seven CoinMarketCap readings used at the decision. Late or stale snapshots are excluded, never imputed. |
| 7 | 1:02.5 | Forecast family | K-N-N, TimesFM and Chronos forecasts stay separate and visible. Disagreement and missing data are shown, not hidden. |
| 8 | 1:13.2 | Bounded V3 GLM and evaluation gate | A separate V3 model judgement can move the score by five points at most, and only with both CoinMarketCap and other evidence. Conclusions wait for one hundred resolved decisions. |
| 9 | 1:24.1 | Live Worker response: credit ledger | The Worker's credit ledger matches the CoinMarketCap account counter. The API key stays a Worker secret. |
| 10 | 1:33.0 | Live Worker response: V3 results | V3 results are stored and served read-only, from the CoinMarketCap endpoints listed here. |
| 11 | 1:42.0 | End card | CryptoPulse and CoinMarketCap. Research only, no accuracy claim. Links are on screen. Build with C-M-C. |

## Mixing a recorded voice track into the video

Record one audio file following the timings (for example `voice.m4a`), then:

```bash
ffmpeg -i cryptopulse-cmc-demo-v3.mp4 -i voice.m4a -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -shortest cryptopulse-cmc-demo-v3-voice.mp4
```
