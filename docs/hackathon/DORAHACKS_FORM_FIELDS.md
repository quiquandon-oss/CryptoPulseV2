# DoraHacks BUIDL form: paste sheet (QUI-22)

Source of truth: `CMC_HACKATHON_SUBMISSION.md` (same folder). Field names follow the usual DoraHacks BUIDL form; if a label differs on the page, match by meaning. Do not paste anything that is not below.

**Before you start:** post on X first (§8 of the submission doc), because the X post URL is a required field. DoraHacks gives the BUIDL link only after the first save, so either save a draft, copy its link, then post on X and come back, or post on X without the DoraHacks link and reply to your own post with it.

## 1. BUIDL profile

| Field | Value |
|---|---|
| BUIDL name | CryptoPulse Global Market Intelligence |
| Logo | Optional. No CoinMarketCap logo (licence). |
| Vision / one-liner | CryptoPulse sees the whole crypto market with CoinMarketCap data and tests, prospectively and without accuracy claims, whether that point-in-time context adds value to sentiment research. |
| Category / tags | AI, Data & Analytics, DeFi tooling (pick the closest the form offers) |
| Is this an AI agent / AI project? | Yes |
| GitHub | https://github.com/quiquandon-oss/CryptoPulseV2 (also mention https://github.com/quiquandon-oss/PulseWorkerV2 in Details) |
| Project website / demo link | https://quiquandon-oss.github.io/CryptoPulseV2/#market |
| Demo video | See the video note below. |
| Social link | Your X profile |

### Video note

The doc's link `.../raw/main/docs/hackathon/cryptopulse-cmc-demo-v3-voice.mp4` **only works after this branch is merged to main.** Until then use:
https://github.com/quiquandon-oss/CryptoPulseV2/blob/claude/qui22-hackathon-submission/docs/hackathon/cryptopulse-cmc-demo-v3-voice.mp4

If the form only accepts YouTube/Vimeo, upload the mp4 there as unlisted and paste that link.

## 2. Details (markdown body)

Paste, in this order, from `CMC_HACKATHON_SUBMISSION.md`:

1. §1 One-paragraph description
2. §2 What CMC made possible (both tables + "What is and is not claimed")
3. §3 Sentiment V3 (keep the latest observation table, 6 Dec; the 28 Nov table is optional)
4. §4 CMC API endpoints used
5. §5 Real API request code and response
6. §6 Limitations and safeguards
7. §7 Demo (links only; the 90-second script is internal, leave it out)
8. Repos line from the header: `quiquandon-oss/CryptoPulseV2` (dashboard) and `quiquandon-oss/PulseWorkerV2` (Cloudflare Worker)

Leave out §9 (internal checklist) and §10 (internal cost plan), except this one line if there is space: *Internal ceilings: 300 CMC credits/day and 9,000/month, enforced by atomic reservation; zero additional spend.*

Keep the attribution line in the body: **Data provided by [CoinMarketCap.com](https://coinmarketcap.com).**

## 3. Hackathon submission step

| Field | Value |
|---|---|
| Hackathon | CoinMarketCap API Hackathon Round 2 |
| Track | AI Agents & Automation (one track only) |
| X post URL (required) | Your post URL, e.g. `https://x.com/<you>/status/<id>` |
| CMC endpoints used (if asked) | Copy the §4 table |
| Team | You (owner) |

## 4. X post (owner posts)

Same text as §8 of the submission doc (now corrected: the earlier draft was 286 characters, over the limit). The rules want the DoraHacks link and the video in the post (X counts each link as 23 characters; total 278):

```
CryptoPulse now sees the whole crypto market with @CoinMarketCap. Sentiment V3 tests whether point-in-time CMC breadth, dominance and market mood add value to sentiment. Research only; no accuracy claims. #BuildwithCMC

Demo <video link>
BUIDL <DoraHacks BUIDL link>
```

## 5. Final check before Submit

- [ ] Track: AI Agents & Automation
- [ ] GitHub repo and live dashboard links open
- [ ] Video link opens (branch link until merge)
- [ ] X post is live, has #BuildwithCMC, URL pasted
- [ ] No API key, token or password anywhere in the text or images
- [ ] No claim that CMC or V3 improved accuracy
- [ ] Submitted before Wed 9 Dec 2026, 23:59 UTC
