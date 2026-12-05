# QUI-17 Aurora · PR 3 — Learning screen handoff

## Branch and dependency

- Head branch: `qui17-aurora-learning-chatgpt`
- Base branch: `main` (since 5 Dec 2026, after PR #90 merged as a2e83ad and PR #91 merged as e7f0482).
- The PR was first stacked on PR #91. It is no longer stacked. The branch history still contains the original PR #90/#91 commits (main holds them as two squash commits), so GitHub counts about 53 commits ahead of `main`. The file diff against `main` contains only the Learning changes; a squash merge adds only that diff.
- PR #92 must remain draft until Claude and ChatGPT complete the §16 review and Olivier approves the final mobile screenshots.

## Approved screen contract

Implement only the third Aurora screen from PR #88:

1. **Progress** — V2 final BTC 24 h directional accuracy against the 60% objective, with resolved denominator, 95% interval, Brier baseline/final and GLM applied/helpful/harmful counts. The target is an objective, not a claim of achieved performance.
2. **Sentiment track record** — V1, V2 analogue, V2 signal and V2 k-NN, using persisted SV2F-1 24 h evaluation data. Show per-series right/checked, accuracy, 95% interval and Brier where supplied. Denominators may differ; do not imply a head-to-head ranking.
3. **V2 Challenger / QUI-11** — reuse the existing QUI-11 view, model, status loader and graph. It remains research-only and display-only. Do not change the frozen thresholds, protocol, start gate, or outcome embargo.

The Sentiment V2 navigation is exactly **Decision / Forecast / Learning / More**. The More screen states that the other product areas remain unchanged. No separate Decisions history screen is exposed. P5 removes that UI history only; persisted decision/GLM records are untouched.

## Data lineage used by this draft

- Progress: existing read-only `GET /api/glm/evaluation`, interpreted by the existing `glmEvalModel()` helper.
- Sentiment track record: existing read-only `GET /api/sv2-forecast?horizon=24`, interpreted by `sv2fState()` and `sv2fTrackRows()`.
- QUI-11: existing `loadQui11()`, `q11Model()` and existing view renderer; moved inside Learning without changing its protocol or API.

No mockup snapshot values are hardcoded. Missing, empty, unavailable and error responses must remain visibly unavailable; no substitute numbers are allowed.

**Review point:** the current GLM evaluation view model exposes the final accuracy rate and resolved count, not a dedicated exact correct-count field. This draft mirrors the PR #88 mockup's `round(rate × resolved)` reconstruction for the displayed count and Wilson interval. Claude must verify that the source rate precision makes this reconstruction safe; if not, retain the rate/denominator and mark the count/interval unavailable rather than inventing precision.

## Implementation boundary

Frontend and tests only. No Worker/D1/endpoint/API-contract/model/weight/threshold/prompt/secret/workflow/migration changes. The screen reads only the existing GET endpoints listed above; it makes no production data writes and does not change served probabilities. No merge or deployment.

## Claude verification checklist

- Confirm the screen matches PR #88 Learning & Audit at 320, 360 and 390 px, including expanded track-record details and the QUI-11 graph.
- Verify the four-tab navigation and all legacy redirects; preserve every unaffected non-V2 route.
- Verify source fields and denominator semantics for each metric. Check the approximate-count caveat above.
- Confirm the QUI-11 panel is display-only, retains its frozen gate/protocol, and shows no outcomes before its authorised day-30–32 read.
- Check empty, 404/unavailable, malformed and error responses; missing values must not become zero.
- Run the full unit suite and browser-smoke. Provide the CI run IDs, 320/360/390 screenshots, expanded-state captures, and a line-by-line PR #88 compliance checklist.
- Keep this PR draft. Do not merge or deploy. Return findings to ChatGPT for independent review before Olivier's final decision.

## Final visual evidence (mobile pill navigation, ChatGPT 19243dfb)

Committed captures; do not rely on Linear attachments, which expire.

| File | Content |
|---|---|
| `pr3-final-vs-mockup-390.png` | PR #88 mockup (left) vs implementation at 390 px, Learning first screen with the floating pill bar |
| `pr3-final-vs-mockup-320.png` | PR #88 mockup (left) vs implementation at 320 px |
| `pr3-final-more-sheet-390.png`, `pr3-final-more-sheet-320.png` | More sheet open above the pill (V2 · More + 7 other areas). The mockup has no More sheet state. |
| `pr3-nav-320/390-decision.png`, `pr3-nav-320/390-learning.png` | Pill bar on Decision and Learning |
| `pr3-learning-vs-mockup-details.png` | All Details open, mockup vs implementation |
