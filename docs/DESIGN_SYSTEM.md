# CryptoPulse V2 design system (OD-17)

Cosmetic layer applied on 2026-11-21 after the mobile UI/UX audit (375×812 and 430×932). Nothing functional changed: the same data, requests and calculations. Charts (Chart.js) are a locked black box. Only their container changed: a 48 px band above the plot holds the full-screen button, which is now always visible.

## Tokens (`:root` in `index.html`)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0B0E11` | page |
| `--surface-1` | `#14181C` | cards |
| `--surface-2` | `#1C2126` | nested blocks, inputs, card-table rows |
| `--surface-3` | `#242A30` | sheets, progress tracks |
| `--hairline` | `rgba(186,201,205,.12)` | card borders |
| `--text-1` / `--text-2` / `--text-3` | `#E6E8EC` / `#BAC9CD` / `#98A4A8` | numbers and titles / body / captions (≥ 5.7:1 on every surface) |
| `--accent` | `#00E0FF` | selection, links, V2 |
| `--bull` / `--bear` | `#4AE176` / `#FF8A80` | gain or UP / loss or DOWN, always with ▲▼ or a sign |
| `--warn` / `--neutral` / `--research` | `#FBBF24` / `#94A3B8` / `#A78BFA` | caution / no signal / research-stage items |

Tailwind classes use the same hex values. Duplicate accents were merged (25 colours → 13).

## Type and numbers

| Element | Rule |
|---|---|
| Body and data text | 12 px minimum |
| Uppercase labels | 11 px |
| Card titles | 15 px |
| Hero numbers | 24–30 px mono |
| Numbers everywhere | `tabular-nums`, so values don't jitter when they update |
| Inputs on phones | 16 px (no iOS zoom on focus) |

## Touch and navigation (phones)

- **Touch targets:** 44 px minimum for buttons, inputs, selects and summaries. 40 px for segmented chips. Inline links inside sentences are exempt.
- **Section tabs:**
  - sticky at the top
  - short labels: V1 Overview · Forecast · History · Trader, and V2 Overview · Forecast · Price models · Evidence
  - the active tab scrolls into view
- **Bottom nav:** 64 px, with safe-area padding (`viewport-fit=cover`).
- **More:** a bottom sheet with a handle and a dimmed backdrop. It closes on an outside tap or Escape.
- **Header:** shows the current area name. Refresh is labelled "Refresh data".

## Components

- **Chips:**
  - solid = established state
  - outline = proposed / research / unvalidated
  - dashed = not enough data yet
  - a word is always written on the chip
- **Collapsible tiles:** secondary cards fold to their title plus a plain one-line summary (`UX_SUMMARIES`). The whole folded tile is tappable, and the chevron is a 44 px button. Your choice is remembered per device.
- **Wide tables on phones:** they turn into stacked cards, one per row, each value with its column name. This is automatic when a table is wider than its box.
- **Loading:** shimmer placeholders replace "Loading…" text.
- **Empty Portfolio:** one onboarding tile ("Add an account" / "Import a file") instead of empty charts.
- **Reduced motion:** honoured.

## Screen layouts

| Screen | Layout |
|---|---|
| Holdings | values → projection tiles → value history → BTC chart (live, 12H) → holdings → allocation (owner request 2026-11-22: charts above the holdings) |
| Transactions | ledger first; floating **+ Add** button on phones opens the form |
| Projection | chart → lines (cards on phones) → walk-forward test; copy card folded at the bottom |
| V1 Overview | the reading as a large number, freshness and age on one line |
| V2 Overview | hero row with the current V2 and V1 numbers above the chart |
| Comparison | one verdict per coin (chip + one sentence); full wording under "How this is decided" |
| Evidence | the before → after table is compact and grouped by day |
| Alerts | one summary line and a daily database-reads bar |
| Settings | grouped list; the test-server switch sits under Developer and asks for confirmation |

## Not built

Light mode was optional in the proposal. The locked charts are drawn for a dark background, so a light theme would need chart changes, which are outside the lock.
