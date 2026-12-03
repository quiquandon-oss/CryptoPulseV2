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
