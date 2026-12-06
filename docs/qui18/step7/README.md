# QUI-18 step 7: Settings (System health and functions + Settings)

Scope (Olivier, 6 Dec 2026): the Settings page only, meaning **System health and functions** and the **Settings** list.
Alerts (operational and V1 market alerts) is not in this step. Step 6 (Market) is cancelled: the Market area is for the Hackathon.

- Mockup: `settings-mockup.html` (static, `?state=ok|loading|error`).
- Captures: `captures/current-settings-{390,1280}.png` (live site), `captures/mockup-ok-{320,390,1280}.png`, `captures/mockup-{loading,error}-390.png`.
  The mockup captures were regenerated from this commit's `settings-mockup.html` (D3): `mockup-ok-320.png`, `mockup-ok-390.png`, `mockup-ok-1280.png` (default state, ring 35 of 39 live, group headers wrap at 320 px), `mockup-loading-390.png` and `mockup-error-390.png` (separate states). No horizontal overflow, no control under 44 px, no `href="#"` link.
- Links and buttons in the mockup are illustrative (D2). A note at the top says so, and each one names its app destination in its title.
- Data: a snapshot of the live `GET /api/ops/health` (generated 2026-12-06 06:40 UTC) and the public GitHub Actions API.

Current position (after ChatGPT 04f0c70a and Olivier's decisions aadbf3da). §4 keeps the record of the corrections.

## 1. Review: DISABLED, STALE and UNKNOWN rows

The live page today shows 44 rows: 35 LIVE, 2 DELAYED, 2 DOWN, 4 DISABLED, 1 UNKNOWN.
The app has no STALE status. "Stale" shows as DELAYED or DOWN.

| Row | Status today | Source of the status | Used by V2? | Finding | Proposal |
|---|---|---|---|---|---|
| Corrected k-NN core (shadow, knn-core-v2) | DISABLED | config `KNN_V2_SHADOW_ENABLED` | No: shadow only, never fed V2 | Off | Closed "Disabled / retired" group, not counted (approved, aadbf3da) |
| Gemini daily analysis | DISABLED | config `GEMINI_DAILY_CRON_ENABLED` | No: the GLM daily analysis replaced it | Off | Closed "Disabled / retired" group, not counted (approved, aadbf3da) |
| Research experiment EXP-002 (scheduled) | DISABLED | config `EXP002_CRON_ENABLED` | No: closed experiment | Off | Closed "Disabled / retired" group, not counted (approved, aadbf3da) |
| Research experiment EXP-003 (scheduled) | DISABLED | config `EXP003_CRON_ENABLED` | No: closed experiment | Off | Closed "Disabled / retired" group, not counted (approved, aadbf3da) |
| Scheduled cron: daily 07:00 + GLM hours | UNKNOWN, "no run recorded" | `d1_usage_daily` scheduled keys | Yes | **False "no info".** `ops-health.js` looks for the old cron keys. The current `wrangler.toml` cron is `0 1,2,4,5,7,8,10,11,13,14,16,17,19,20,22,23 * * *`, which the check does not know. GLM daily ran 10.7 h ago, so the cron runs. | Keep visible as UNKNOWN with its cause. **Worker fix** (separate, outside QUI-18) |
| Event detection schedule (GitHub Action) | DOWN | GitHub runs | Backup only: the Worker hourly cron runs detection itself (Worker row LIVE) | **False alarm.** Every run since 2 Dec succeeded. GitHub starts the `23 * * * *` schedule only every 6–9 h. | Keep DOWN (status rule unchanged). Add one explanation line: "Latest run succeeded. GitHub scheduled start is behind." |
| Evidence collection (GitHub Action) | DELAYED | GitHub runs | Yes | Every run since 2 Dec succeeded. GitHub starts the 6-hourly schedule about every 12 h. | Keep DELAYED. Same explanation line |
| GLM daily evidence analysis | DELAYED | `glm_runs` | Yes | **Real.** Today: 2 model calls, 0 answered, 2 `invalid_output` | Keep at the top under "Needs attention" |
| GitHub Actions workflows (scheduled) | DOWN | summary of the GitHub rows | — | Duplicates the rows above and turns one false alarm into a second DOWN | **Remove the summary row** (approved). Each GitHub row and the read error stay visible |

## 2. Review: rows with no information

| Item | Shown today | Why | Proposal |
|---|---|---|---|
| Worker requests, errors, CPU p50/p99 | NOT AVAILABLE | needs the Worker secrets `CF_ANALYTICS_TOKEN` and `CF_ACCOUNT_ID`, never configured | Remove the rows from the usage figures; list them once in "Not available · not counted". Configuring the token is a §12 secret decision |
| GitHub billable minutes, allowance | NOT AVAILABLE | needs an owner token (billing API); not possible from the browser | Same: "Not available · not counted" |
| Daily cron | UNKNOWN | see above (Worker key mismatch) | Keep visible as UNKNOWN until the Worker fix |
| Disabled rows: last success, frequency | "—", "on demand" | nothing runs | Covered by the retirement above |
| GitHub rows when the API limit is reached | "one repository unreadable" | 60 unauthenticated requests per hour per IP. Today the CryptoPulseV2 read returned 403, so the Pages deploy row was missing | Show the read error in "Not available · not counted"; its rows are not shown as healthy |
| Deleted workflow files | 9 requests return 404 (F2) | GitHub still lists workflows whose files were deleted | Out of QUI-18 (F2, loader change) |

## 3. Arrangement (mockup)

1. **Health summary**: one ring (live / need attention / unknown), one sentence, last check times, "Check now".
2. **Needs attention**: only the rows that need action, with the fact behind each status.
3. **What V2 uses**: 39 counted functions in 4 groups (Forecast engines, Data and evidence, Evaluation and learning, Infrastructure). Each group closes to one line with its counts. Related functions share a row. V1 input is labelled.
4. **Usage against limits**: D1 rows read, queries per hourly run, GLM Neurons, GitHub runs this month.
5. **Not available · not counted**: the GitHub read error and the two missing credentials. **Disabled / retired**: the 4 switched-off rows, closed, not counted.
6. **Settings**: data source, time zone, portfolio data, charts, alerts link, Developer (test server, closed by default).

Display only: the Worker, D1, loaders and the status rules do not change. No status is added.

## 4. Corrections after ChatGPT 04f0c70a (F1–F4)

**F1: health totals reconciled.** The earlier mockup said 36 of 40 live. That count included the frontend deploy row,
which the page did not read (GitHub 403), so it is withdrawn. The correct count is **39 functions: 35 live, 3 need attention, 1 unknown**.

| Live page today (44 rows) | Count | In the 39? | Summary bucket |
|---|---|---|---|
| Worker rows LIVE | 26 | yes | Live |
| `api` (ops health route) LIVE | 1 | yes | Live |
| GitHub workflow rows LIVE (TimesFM, Chronos, archive feed, export, forward evaluation, PEV-1P candle archive, PEV-1P counts, staleness alert) | 8 | yes | Live |
| GLM daily (Worker) DELAYED | 1 | yes | Needs attention |
| Event detection (GitHub) DOWN | 1 | yes | Needs attention |
| Evidence collection (GitHub) DELAYED | 1 | yes | Needs attention |
| Daily cron (Worker) UNKNOWN | 1 | yes | Unknown |
| Worker rows DISABLED (knn_shadow, gemini_daily, exp002, exp003) | 4 | no | "Disabled / retired" group, closed, not counted |
| "GitHub Actions workflows (scheduled)" summary row DOWN | 1 | no | duplicate of the GitHub rows above; the read error moves to "Not available" |
| **Total** | **44** | **39** | 35 + 3 + 1 |

Group counts: Forecast engines 13 live + 1 delayed; Data and evidence 8 live + 1 down + 1 delayed; Evaluation and learning 8 live; Infrastructure 6 live + 1 unknown.

**F2: summary sentence.** It now separates the V2 decision, forecasts and Worker data feeds (on schedule) from the GLM daily analysis (no valid answer today), the two late GitHub jobs, the unknown cron and the GitHub read error.

**F3: no new status.** The "Late" proposal is withdrawn. The GitHub rows keep DOWN and DELAYED from the current rule. Each one gets one explanation line: "Latest run succeeded. GitHub scheduled start is behind. The Worker performs the hourly detection."

**F4: missing metric and failed read are separated.** A "Not available · not counted" block lists the GitHub read limit (403, its rows are not shown as healthy) and the two missing credentials (Cloudflare analytics token, GitHub owner token). The unknown daily cron stays visible.

**Disabled rows:** kept in a closed "Disabled / retired" group for traceability, not counted (ChatGPT recommendation, and my earlier alternative).
