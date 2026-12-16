# QUI-45 cone: evidence (16 Dec 2026)

Screenshots at 390×844 (iPhone 13 profile) of Portfolio › Holdings › BTC: forecast vs actual, for the frontend PR on branch
`claude/qui45-quantile-cone`. Not merged, not deployed.

## Data used

| Input | Source |
|---|---|
| BTC prices, TimesFM 24 h forecasts, Chronos-2 ledger | Frozen QUI-44 extract (owner-authorised read, data to 2026-12-13 21:41 UTC). Not committed here. |
| Research summary | Published `chart_summary.json` (`tests/fixtures/qui44-chart-summary-3a98856.json`, with rows). |
| Per-step quantile path | **Reproduced locally** with the pinned Chronos-2 revision `29ec3766…` (`repro_path.py`), for the latest forecasts whose context can be rebuilt from the extract (`BTC_24h_2026-12-13T030121Z`, `BTC_12h_2026-12-13T030121Z`). Not production-stored: production starts storing `quantile_path` with the first EXP-008 run after PulseWorkerV2 PR #258. |

Reproduction check: rebuilt context `context_sha256` matches the stored value for both forecasts. Max relative difference
of the local headline values against the stored ones is 7.7e-8 (24 h) and 0 (12 h), which is float32 machine noise. The
frontend requires the last step's 0.1 / 0.5 / 0.9 to equal the stored headline exactly, so those three cells were set to the
stored values. The path is still monotone at every step. Result: `reproduced_quantile_paths.json`.

The clock is fixed at 2026-12-13 21:30 UTC. Fixed and sticky navigation bars are hidden for the capture only.

## Files

| File | Shows |
|---|---|
| `qui45-cone-390x844-12H*.png` | 12H window. The cone of the latest 24 h forecast extends past "now" to its target. |
| `qui45-cone-390x844-24H*.png` | 24H window. |
| `qui45-cone-390x844-7D*.png` | 7D window. The cone is labelled "Chronos-2 latest 24 h range, per 3 h step". |
| `qui45-cone-390x844-7D-all-expanded.png` | Every fold open: matched comparisons, "How to read the bands", "More: method and source" and "How to read this chart". |
| `qui45-cone-390x844-24H-fallback-no-path*.png` | Same data without `quantile_path` (all forecasts before 16 Dec). No cone; the q10–q90 bar stays and the note says why. |

`*-viewport.png` is what the phone screen shows around the plot; the plain file is the whole card.

Rerun: `node evidence/qui45-cone-2026-12-16/shots.cjs <page-url> <extract-dir> tests/fixtures/qui44-chart-summary-3a98856.json <out-dir> [<ledger-without-path>]`.
