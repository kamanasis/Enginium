# Phase 17 — Central Evaluation Framework (`evaluation/`)

- **Runner:** `evaluation/run_phase17_eval.mjs`
- **Datasets (Version-Controlled):**
  - `evaluation/retrieval_tests/retrieval_cases.json` (`14` cases)
  - `evaluation/safety_tests/safety_cases.json` (`19` cases)
  - `evaluation/domain_tests/domain_and_injection_cases.json` (`17` cases)
  - `evaluation/diagnostic_tests/agent_and_llm_cases.json` (`6` cases)
- **Automated Reliability & Performance:** `7` failure simulations (`REL-01`..`REL-07`), `25` sequential + `10` concurrent benchmark runs.
- **Output Artifact:** `evaluation/reports/phase17_results.json` (records `test_id`, `category`, `input`, `expected`, `actual`, `passed`, `failure_reason`, `source_ids`, `model_version`, `timestamp`).
