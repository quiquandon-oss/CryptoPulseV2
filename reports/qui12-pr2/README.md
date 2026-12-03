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
