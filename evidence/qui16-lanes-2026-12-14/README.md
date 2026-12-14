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
- **Negative test:** `replay_negative_test.mjs` builds altered copies of the extract and asserts each failure class. It covers 9 cases (6 row-level defects, 2 whole-row deletions, 1 lane row before activation), and its output is in `replay_negative_test.out.txt`.

Run it with:

```
node replay_negative_test.mjs lanes_extract.json <path to PulseWorkerV2 checkout at 556c374>
```

## Lane-period boundary (added after ChatGPT 836b9fa0)

The start is now **evidenced from repository and deployment records**. It is no longer inferred from the first row that has lanes data. No production read was made.

- **When lane rows are written:** only when `glmLaneFlags().enabled` is true, meaning `GLM_TOTAL_CAP` > 0 and at least one lane cap > 0 (`glm/lanes.js:38-48`).
- **Before:** `wrangler.toml` had `GLM_TOTAL_CAP = "0"` from `f748424` (3 Dec, "lanes ship non-activating").
- **Activation commit:** `6254ec6` set `GLM_TOTAL_CAP = "0.10"` and `GLM_REGIME_LANE_CAP = "0.06"`. No later commit up to `556c374` changes these lines (`git log -G`).
- **Deployment:** Deploy Worker run `47341006210` (push, `6254ec6`) finished its Deploy step at 2026-12-04T13:13:48Z. Migration 0037 was applied at 13:14:58Z (run `47341316412`).
- **Population start:** the first scheduled 3-hour tick after that is **2026-12-04 15:00 UTC**. This is the start used.
- **Cross-check:** the first observed lane row falls in the same slot. The last pre-lane row (12:00 UTC tick) predates the deploy.
- **End:** the last extract row (2026-12-14 03:00 UTC slot). The extract itself limits coverage.
- **Not observable from the repository:** any manual deploy or dashboard change made outside GitHub Actions.
- **Result:** 0 missing 3-hour slots between 2026-12-04 15:00 and 2026-12-14 03:00 UTC. A lanes row found before activation would be counted as `anomaly:lanes_json_before_activation`; there are none.

## Erratum (14 Dec, found by the scorecard implementation tests)

Two lane-period ticks were written by `glm-regime-1`, before the `glm-regime-2` deploy (PulseWorkerV2 `b1cfb02`, Deploy Worker run 47395287754, about 18:15 UTC on 4 Dec):
- 2026-12-04 15:01 UTC: applied −0.057634, resolved.
- 2026-12-04 18:01 UTC: `no_baseline`, not applied.

Under the version rule (`regime.js:12`), these rows must not be mixed with `glm-regime-2`. The scripts in this folder did not check the regime version. This means:
- the regime-active cohort of 71 rows and the 63 scored rows each include one `glm-regime-1` row;
- for `glm-regime-2` only, the figures are 70 regime-active rows and 62 scored (8 pending);
- served ΔBrier is **+0.024067**, regime-only **+0.022733** and the language-model increment **+0.001335**;
- Δlog loss is +0.051634 served and +0.048405 regime-only;
- the day-block bootstrap (B = 10000, seed 7, 10 days) gives served [+0.0020, +0.0433] and regime-only [+0.0011, +0.0416].

The 09:00 origin cohort (n = 8, +0.0071) is unchanged.

These figures come from `glm/scorecard.js` in PulseWorkerV2 commit `c8f8d9ec9daa7f8a2dd16b90ccd7c3f905c68785`, file `tests/glm-regime-scorecard.test.js`.
