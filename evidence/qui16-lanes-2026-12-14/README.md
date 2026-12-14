# QUI-16 evidence: regime-lane extract, 14 Dec 2026

This folder holds evidence only. It is not part of the app, and it was published with Olivier's approval on 14 Dec 2026 for ChatGPT's independent re-run.

## Files

- **`lanes_extract.json`**
  - The single read-only D1 response (Cloudflare D1 API, database `sentiment-history`).
  - Ran at about 2026-12-14 05:15:46 UTC. The time comes from local file timestamps.
  - Meta: `rows_read` 646, `rows_written` 0, `changed_db` false.
  - 190 rows.
- **The query:** `glm_adjustments` LEFT JOIN `predictions` LEFT JOIN `glm_adjustment_lanes`, filtered to BTC 24h, `chosen_variant IS NOT 'staging_probe'`, `ORDER BY prediction_ts DESC LIMIT 500`. This is the same filter as `/api/glm/evaluation` (PulseWorkerV2 `glm/runner.js:731-736` @ `556c374`).
- **`offline_sensitivity.py`**: produces the leave-one-day-out analysis, the dependence checks (tick and day-block bootstrap) and the 09:00 origin cohort. Its output is in `offline_sensitivity.out.txt`.
- **`attribution_71.py`**: produces the 71-row proposed-to-applied path. It writes `attribution_71.csv`, and its output is in `attribution_71.out.txt`.

## How to re-run

```
python3 -I offline_sensitivity.py lanes_extract.json
python3 -I attribution_71.py lanes_extract.json attribution_71.csv
```

- Needs only the Python standard library.
- Makes no network call.
- The bootstrap uses a fixed seed (7).

## Linear comments

QUI-16 comments `6a33696b`, `1776ff13`, `aa246a47` and `552bffab`.

This is informational analysis, not financial advice.

## Regime-only counterfactual replay (added after ChatGPT f14bc301)

- **`replay.mjs`** imports the real `composeLanes()` from PulseWorkerV2 `glm/lanes.js` at commit `556c374`.
- It works in two steps:
  1. It replays the recorded composition and checks that it reproduces the served final on all 71 regime-active rows.
  2. It replays again with every non-regime term set to 0, keeping the same caps and no-flip order.
- Its output is in `replay.out.txt`.

Run it with:

```
node replay.mjs lanes_extract.json <path to PulseWorkerV2 checkout at 556c374>
```

## Full population and the replay gate (added after ChatGPT d3d2c770)

`replay.mjs` now places **every** extract row in exactly one class; no row is skipped silently.

- **Expected ticks:** one per 3-hour UTC slot (`worker.js:11982-11988` @ `556c374`). The script lists any missing slot in the lane period.
- **Missing or malformed lane data:** missing lane rows, unparseable or missing regime records, and missing regime terms are each counted as `unavailable`, with the reason.
- **Negative test:** `replay_negative_test.mjs` builds altered copies of the extract and asserts each failure class. It covers 6 cases, and its output is in `replay_negative_test.out.txt`.

Run it with:

```
node replay_negative_test.mjs lanes_extract.json <path to PulseWorkerV2 checkout at 556c374>
```
