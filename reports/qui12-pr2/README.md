# QUI-12 PR-2: Sentiment V2 Overview, screenshot evidence

Fixture data (`tests/fixtures/stage2-api.json.gz`), Playwright Chromium, device scale factor 2. Each image shows the reading row and the chart card. `before-*` = `main`, `after-*` = this PR.

| Width | Files |
| -- | -- |
| 1440 px | `before-1440.png`, `after-1440.png` |
| 390 px | `before-390.png`, `after-390.png` |
| 320 px | `before-320.png`, `after-320.png` |
| 200% zoom, 1440 px window (720 CSS px) | `before-1440-zoom200.png`, `after-1440-zoom200.png` |
| 200% zoom, 1280 px window (640 CSS px) | `before-1280-zoom200.png`, `after-1280-zoom200.png` |

Checks (Playwright, after):
- No horizontal page overflow at any width. No page errors.
- Period selector `24H|7D|1M|All`: 7D selects and reloads.
- The full-screen control opens and closes.
- The tooltip shows in both panels, with the same lines as before (V1, V2, BTC).
- The forecast link opens `#sentiment-v2/v2forecast`.

## Panel geometry (measured from the rendered Chart.js scales, CSS px inside the canvas)

| Viewport | BTC panel (top–bottom) | Sentiment panel (top–bottom) | Overlap | Shared x range | Same x for the same reading | BTC ticks | Sentiment ticks |
| -- | -- | -- | -- | -- | -- | -- | -- |
| 1440 | 9–178 | 178–346 | 0 | 76–935 | yes | $54,000…$62,000 (5) | 0, 50, 100 |
| 390 | 9–138 | 138–266 | 0 | 56–317 | yes | $54,000, $58,000, $62,000 | 0, 50, 100 |
| 320 | 9–138 | 138–266 | 0 | 56–247 | yes | $54,000, $58,000, $62,000 | 0, 50, 100 |
| 1440 @ 200% | 9–178 | 178–346 | 0 | 76–631 | yes | 5 | 3 |
| 1280 @ 200% | 9–178 | 178–346 | 0 | 76–551 | yes | 5 | 3 |

Markers (selective): V1 and V2 keep a marker on every reading, because each one encodes its source or method (hollow V1 = hourly server reading, hollow V2 = earlier method `sv2-1.0.0`). BTC points encode nothing, so BTC has no per-point marker (radius 0). A point appears on hover.

Strokes (shared chart spec, QUI-12 `ea4ea270`): primary series V2 and BTC 1.75 px, secondary series V1 1.5 px. The `after-*` images were taken again at these values (commit `8d018b7`). `after-1440-tooltip.png` and `after-390-tooltip.png` show the tooltip.

## Integrated test run: #86 + #87 combined (local, fixtures only)

`main` @ `fa80436` + #86 @ `67a5a99` + #87 @ `8d018b7`. The only merge conflict was in `tests/view-models.test.mjs` (both PRs append tests at the end); both blocks are kept.

- Unit: `node --test tests/*.test.mjs`: 227 pass, 0 fail.
- Browser smoke (counts from the log, not the job status):

| Script | PASS | FAIL |
| -- | -- | -- |
| stage2-smoke | 58 | 0 |
| stage7-portfolio-smoke | 32 | 0 (first run: 27 / 5, see note) |
| projection-smoke | 24 | 0 |
| holdings-cards-smoke | 17 | 0 |
| ops-panel-smoke | 74 | 0 |
| market-pulse-smoke | 53 | 0 |
| comparison-smoke | 167 | 0 |
| backup-smoke | 6 | 0 |
| cmc-smoke | 49 | 0 |
| sv3-smoke | 26 | 0 |
| beginner-view-smoke | 82 | 0 |
| sv2-forecast-smoke (not in CI) | 112 | 0 |
| stage3-smoke (not in CI) | 21 | 0 |
| stage8-alerts-smoke (not in CI) | 16 | 0 |
| trader-smoke (not in CI) | 24 | 0 |

Note: stage7-portfolio-smoke failed 5 FX/portfolio checks on its first run, then passed 32/32 on four later runs on this tree and on `main`. These checks are outside QUI-12 (portfolio FX). The failure is intermittent and is recorded, not hidden.
