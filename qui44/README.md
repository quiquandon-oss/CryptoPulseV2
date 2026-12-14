# QUI-44 chart summary: CryptoPulse V2 research data (read-only)

**What this is.** This branch holds only data. It is the read-only input for the CryptoPulse V2 BTC "Forecasts vs actual" chart (QUI-45).
- The data is CryptoPulse V2 research: EXP-004 TimesFM 2.5 and EXP-008 Chronos-2, BTC, 12 h and 24 h.
- It is **not** CryptoPredict X and **not** production-model accuracy.
- Informational, not financial advice.

| File | Content |
|---|---|
| `chart_summary.json` | Schema `qui44-chart-summary-1`. Per-horizon eligible and matched counts, error medians and P90, the no-change baseline, paired comparisons with the dual decision rule, the configuration and revision segments, the Chronos interval hit rate, timing = not measurable, and one row per stored forecast (population, join, ±5 min actual, APE) |
| `chart_summary.schema.json` | JSON Schema for the file above |
| `SHA256SUMS` | Hashes of both files |

**How it was generated.**
- `research/qui44_scorecard/export_chart_summary.py`, PulseWorkerV2 branch `ccr-8eb66a3a-kz2m0v`, exporter commit `1d1c170ee4d75f0bf5e644cdfe9e38b2415ed83a`.
- Source: the frozen scorecard outputs at commit `586aee4e71a2407012843ab7544b58dfc0229159` (scorer `qui44-scorecard-3`).
- No value was edited by hand. The SHA-256 hashes of the input files are recorded inside the JSON (`source.*_sha256`).

**Authorisation.** Owner decision on QUI-45, 2026-12-14: publish read-only research data on a dedicated `research-data/*` branch.
