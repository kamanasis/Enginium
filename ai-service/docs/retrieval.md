# Retrieval, Metadata Filtering & Reranking

- **Hard Metadata Filtering (`app/metadata/filter.mjs`):** Executed *before* scoring. Enforces `verification_status`, `vehicle_type` (`motorcycle` vs `scooter`), `vehicle_models`, `vehicle_generation`, and `model_year`. Incompatible platforms are excluded, never merely down-ranked.
- **Keyword Retrieval (`app/retrieval/keyword.mjs`):** BM25 (`k1 = 1.5`, `b = 0.75`) with mechanical synonym expansion (`CVT` → `variator`, `v-belt`, `centrifugal-clutch`, etc.).
- **Semantic Retrieval (`app/retrieval/semantic.mjs`):** Cosine similarity over L2-normalized 384-d vectors.
- **Hybrid Fusion (`app/retrieval/hybrid.mjs`):** Reciprocal Rank Fusion (`rrfK = 60`, `keywordWeight = 0.52`, `semanticWeight = 0.48`) preserving `keyword_score` and `semantic_score`.
- **Reranking (`app/ranking/reranker.mjs`):** Deterministic multi-signal fallback (fused score + title/component lexical hits + `exact_model` boost + `verified` source boost + hazard/spec intent boost). Safety classifications are preserved independently and never suppressed.
- **Evidence & Citations (`app/context/assembler.mjs`, `app/citations/lineage.mjs`):** Returns structured `EvidencePackage` with `insufficient_evidence` / `out_of_scope` detection and traceable `source_id`, `document_id`, `file_path`, and `source_location`.
