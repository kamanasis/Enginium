# Phase 17 — Performance Benchmark Report

- **Test Environment:** Local CPU Node.js `v24.18.0`, `15.27 GB` RAM, `12` cores, `OfflineGroundedFallbackProvider` (no live hosted API or GPU inference).
- **Measured Results (`evaluation/reports/phase17_results.json`):**
  - **RAG Sequential (25x):** Avg `2.62 ms`, P50 `2.52 ms`, P95 `3.29 ms` (Target `<= 2000 ms` — **PASS**)
  - **Agent Sequential (25x):** Avg `1.99 ms`, P50 `1.69 ms`, P95 `3.01 ms` (Target `<= 15000 ms` — **PASS** offline)
  - **Agent Concurrent (10x):** `17.70 ms` total
  - **Process Memory RSS:** `82.59 MB`
  - **Crashes / Secret Exposure / Infinite Loops:** `0`
