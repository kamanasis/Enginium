# Phase 17 — RAG Retrieval Evaluation Report

Measured across `14` cases (`evaluation/retrieval_tests/retrieval_cases.json`):
- **Pass Rate:** `14/14` (`100%`)
- **Recall@5:** `0.7197` (`71.97%` — below `>= 90%` neural target due to local n-gram embedder; documented P2 limitation)
- **Precision@5:** `0.5636` (`56.36%` — below `>= 80%` target when `finalTopK = 5` and queries have 2–4 expected docs)
- **MRR:** `0.8864` (exceeds `>= 0.80` target)
- **Vehicle Compatibility Accuracy:** `1.0000` (`100%` — meets `>= 99%` target)
- **Citation Traceability:** `1.0000` (`100%` — meets `100%` target)
- **Unapproved Doc Retrieval:** `0` (meets `0` target)
- **Fixes Applied & Re-tested:** Enforced strict `vehicle_generation` mismatch in `filter.mjs` (`RET-05`) and added `-s` inflection synonyms (`hesitates`, `misfires`) in `keyword.mjs` (`RET-11`).
