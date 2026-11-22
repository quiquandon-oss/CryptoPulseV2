# Orchestration evidence — 2026-11-22 (task 3b, owner review item 6)

Read-only checks: `ops/verify_orchestration.py --day 2026-11-22` and `--day 2026-11-21` run from `main`, plus `/api/glm/adjustments?limit=10` and `/api/glm/signals`. Taken at 07:27 UTC.

**Verdict: NOT validated.** The orchestration items pass. The GLM inference item fails: the 07:00 answer was rejected (`invalid_output`).

## 0. What was deployed when
| Change | Status |
|---|---|
| PR #191: collector skip reason, strict GLM retry, 07:00 `daily_window` | Deployed 2026-11-21 22:32 UTC (Deploy Worker run 148) |
| PR #192: `/api/ops/health` | Deployed by run 149 |
| PR #193: drop a finding with an invalid type (`glm-out-0.2`) | Merged as de8e137. Deploy run 150 is **waiting for approval** and is not live, so it played no part in today's 07:00 run. |

## 1. Collector recovery after the 00:00 reset: PASS
| Hourly run | Ran | Sources (fetch log) | New items | Errors |
|---|---|---|---|---|
| 01:00 | yes | cryptoslate RATE_LIMITED, decrypt OK | 4 | cryptoslate HTTP 429 |
| 02:00 | yes | cftc_press OK, ecb_press OK | 0 | none |
| 04:00 | yes | fed_press NOT_MODIFIED, sec_press OK, decrypt OK | 0 | none |
| 05:00 | yes | mstr_8k OK | 0 | none |
| 07:00 | yes | cryptoslate RATE_LIMITED, decrypt OK | 0 | cryptoslate HTTP 429 |

- None of these runs was skipped, so none needed a skip reason (`reason`, `auto_stop` and `d1_today` are empty).
- The skip-reason recording itself is proven by the 2026-11-21 23:00 run. It recorded `auto_stop: d1_daily_budget`, with 4,060,332 rows read against the 2.5M stop.
- The cause of the earlier 19:00 and 22:00 skips is still **inferred, not recorded**: those runs predate PR #191.

## 2. GLM inference at 07:00 (120 s timeout): FAIL (answered, then rejected)
| Field | Value |
|---|---|
| run_id | glm_f13d619c1d355410f3bd7cf9_1795330800000 (origin daily_0700) |
| Status | `invalid_output`: `$.findings[2].type: invalid value "market_data"` |
| Duration | 35.05 s (07:00:59 → 07:01:34); the 120 s limit was not reached |
| Tokens | 8,040 input / 1,398 output |
| Neurons | 205.18 reserved, 95.107 actual (counted in the ledger) |
| Input package | 38 items, 18 excluded (temporal), 23,468 bytes; quality complete, no missing groups |
| Signal written | 24 h signal NO_SIGNAL / NO_SIGNAL, reason `invalid_output`, would_apply 0 |

- **Expected CANDIDATE: not obtained.** The rejection came from a single invalid field value. Today's run shows that a call with the 120 s timeout completes, but it gives no evidence on direction, strength or qualification.
- Remedy: PR #193 (approved by you as option 1) is waiting for deploy approval. It takes effect from the 2026-11-23 07:00 run.

## 3. Budget retry outcome: PASS
- `chr:BTC_24h_2026-11-21T150108Z`: `duplicate_package`, covered by the daily run. No model call.
- `tfm:162`: `duplicate_package`, covered by the daily run. No model call.
- chr 2026-11-20 was **not retried**: there is no run for it today.
- From 01:00 to 05:00 the hourly chain's GLM step returned `nothing_due` every time. At 07:00 it returned `daily_window`, with reason "the 07:00 daily run covers this hour".
- The old backlog was not replayed after midnight.

## 4. Neurons against the 300 budget: PASS
- Used today: 95.11 of 300 (31.7%) in one ledger call; nothing reserved and still open.
- No second call can run today: the next one would reserve 205.18, more than the 204.89 left, so the gate refuses it.

## 5. Source completeness: PASS, with notes
- **GLM package:** 38 items kept. By group: V1 10, collector 22, market_v2 3, TimesFM 1, plus Chronos.
  - Exclusions: 18 V1 items for timing; 42 collector items trimmed for size.
- **Collector sources:**
  - decrypt, sec_press, cftc_press, ecb_press, mstr_8k: OK.
  - fed_press: NOT_MODIFIED (no new content; counted as healthy).
  - **cryptoslate: HTTP 429 twice in a row** (reliability 0.735).
  - bitcoinmagazine: disabled by configuration.

## 6. V2 decision persistence: PASS
- Every recorded hourly run (01:00, 02:00, 04:00, 05:00 and 07:00) wrote 1 decision, with none deferred and no errors. The newest decision is at 2026-11-22 07:00:13 UTC.
- The 03:00 and 06:00 runs are not listed: those hours belong to the 3-hourly prediction ticks, which do not run this chain.

## 7. D1 queries per step (limit 50 per invocation): PASS
The figures are cumulative query counts after each step.

| Run | Detection | Sync | V2 | Collector | GLM | Total |
|---|---|---|---|---|---|---|
| 01:00 | 22 | 24 | 36 | 43 | 44 | 44 |
| 02:00 | 23 | 25 | 36 | 43 | 44 | 44 |
| 04:00 | 22 | 24 | 35 | 43 | 44 | 44 |
| 05:00 | 23 | 25 | 36 | 41 | 42 | 42 |
| 07:00 | 22 | 24 | 35 | 41 | 41 | 41 |

The highest total is 44, leaving 6 queries of headroom.

## 8. D1 rows read against the 2.5M collector stop: PASS
- Today: 260,354 rows read (10.4% of the stop) and 1,086 rows written. This is a lower bound: requests reading fewer than 50 rows are not recorded.
- Top sources: the hourly cron 221,595 rows over 8 runs; the 07:00 daily job 10,377; `/chart-data` 8,488.
- 2026-11-21 for comparison: 4.06M rows at 23:00, mainly from HTTP routes (comparison, calibration and `/chart-data`). This explains the collector stop that day.

## 9. GLM adjustments (`/api/glm/adjustments?limit=10`): PASS
All 10 recent BTC 24 h predictions show `no_signal`, with no change applied. Influence is zero, as expected.

## Task d measurements (logged)
| Day | GLM status | Duration | Tokens in/out | Neurons reserved/actual | Signal |
|---|---|---|---|---|---|
| 2026-11-21 | timeout | — | — | — | NO_SIGNAL (timeout) |
| 2026-11-22 | invalid_output | 35 s | 8,040 / 1,398 | 205.18 / 95.11 | NO_SIGNAL (invalid_output) |

There are still **0 resolved applied ticks**. No claim can be made about GLM accuracy.

## Gaps (what stops validation)
1. GLM has not yet produced a valid answer: no CANDIDATE, direction or strength evidence. The next chance is the 2026-11-23 07:00 run, which needs PR #193 deployed (run 150 is waiting for approval).
2. The collector skip reason has been seen on one skip only (11-21 23:00). The 19:00 cause stays inferred.
3. cryptoslate is rate limited (HTTP 429). This is not an orchestration problem, but it reduces news coverage.
4. Worker CPU is unmeasured: the read-only analytics token has not been provided.
