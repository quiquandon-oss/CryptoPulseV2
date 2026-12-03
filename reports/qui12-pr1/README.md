# QUI-12 PR-1: screenshot evidence

Fixture data (`tests/fixtures/stage2-api.json.gz`), Playwright Chromium, device scale factor 2. Images are cropped to the Sentiment V2 tab strip.

| File | What it shows |
| -- | -- |
| `before-after-1440-390-320.png` | `main` (before) and PR-1 (after) at 1440, 390 and 320 px. It includes the focus and hover states, and a tap on V2 Challenger at 320 px. |
| `after-1440-focus-hover.png` | 1440 px: the focus ring on Technical and the hover tint on Decisions. |
| `before-1440-zoom200.png`, `after-1440-zoom200.png` | 200% zoom of a 1440 px window (720 CSS px viewport). |
| `before-1280-zoom200.png`, `after-1280-zoom200.png` | 200% zoom of a 1280 px window (640 CSS px viewport). |
| `after-1280-zoom200-kbd-challenger.png` | 200% zoom, 1280 px: V2 Challenger opened with the keyboard only (Tab ×6, then Enter). The strip scrolls it into view. |

200% zoom results, before and after:
- No horizontal page overflow.
- No tab label is clipped.
- With the keyboard, the Tab order follows the display order. Enter opens the tab, and the active tab stays visible.
