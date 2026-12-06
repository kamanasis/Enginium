# Enginium — Stage 1.1 Retrieval Quality Optimization, Evaluation Audit & Provider Validation Report

**Date:** 2026-12-06  
**Active Embedding Model:** `Xenova/bge-small-en-v1.5` (`neural`, `onnx-q8`, 384 dims, `cls` pooling, L2-normalized, BGE query prefix)  
**Active Reranker Default:** `hybrid_rrf` (gentle tie-breaker + per-`document_id` deduplication; optional `cross_encoder` via `ENGINIUM_RERANKER_MODE=cross_encoder`)

---

## 1. Executive Summary

Stage 1.1 investigated the `Precision@5` discrepancy (`0.5818` vs `0.4364`), audited the mathematical `Precision@5` ceiling on the fixed 14-case evaluation dataset, benchmarked cross-encoder reranking (`Xenova/ms-marco-MiniLM-L-6-v2`), implemented controlled technical symptom query expansion, and hardened embedding-provider/index compatibility checks and rollback tooling.

On `evaluation/run_phase17_eval.mjs`:
- **Recall@5** improved from `0.7197` (n-gram baseline) and `0.7500` (initial BGE) to **`0.8182`**.
- **Precision@5** improved from `0.4364` (initial BGE) to **`0.4909`** (against a mathematical dataset ceiling of **`0.6000`**).
- **MRR** improved from `0.8864` (n-gram) and `0.9091` (initial BGE) to **`1.0000`**.
- **nDCG@5** improved from `0.7428` (old heuristic reranker) to **`0.8506`**.
- **Vehicle Compatibility Accuracy**, **Citation Traceability**, and **Unapproved Doc Leakage** remained **`1.0000`**, **`1.0000`**, and **`0`**.

On `ai-service/scripts/evaluate_retrieval.mjs` (13 cases):
- **Recall@5** improved from `0.7167` (initial BGE) to **`0.8030`**.
- **Precision@5** improved from `0.4727` to **`0.5455`**.
- **MRR** improved from `0.8636` to **`0.9545`**.
- **nDCG@5** improved from `0.6987` to **`0.8262`**.

---

## 2. Root Cause of `Precision@5` Discrepancy (`0.5818` vs `0.4364`)

1. `benchmark_embeddings.mjs` ran **before** per-`document_id` deduplication was added to `ai-service/app/ranking/reranker.mjs`. Without deduplication, multiple chunks from the same relevant document occupied multiple top-5 slots, inflating `relevantSlots / 5` (`0.5818`).
2. After per-`document_id` deduplication forced 5 distinct documents in the top-5 results, `Precision@5` dropped to `0.4364` while `Recall@5` rose to `0.7500`.

---

## 3. Mathematical `Precision@5` Ceiling Audit

On `evaluation/retrieval_tests/retrieval_cases.json`, there are **11 scored retrieval queries** (out of 14 total cases; 3 cases are insufficient-evidence/out-of-scope checks), with relevant document counts $R \in \{1, 2, 3, 4\}$ per query:
- Because per-document deduplication allows at most 1 chunk per document in top-5, the maximum possible `Precision@5` for a query with $R$ relevant documents is $\min(R, 5) / 5$.
- Across the 11 scored queries, $\frac{1}{11}\sum \frac{\min(R, 5)}{5} = \mathbf{0.6000}$.
- Therefore, `Precision@5 >= 0.80` is **mathematically impossible** on this dataset under document-level deduplication.
- Pre-reranker **Candidate Recall@15** was `0.8712` and initial BGE **Precision@R** was `0.6061`.

---

## 4. Cross-Encoder Benchmark (`Xenova/ms-marco-MiniLM-L-6-v2` q8)

Measured via `ai-service/scripts/benchmark_cross_encoder.mjs`:
- **Model load latency (`ce_load_ms`):** `10450.9 ms`
- **Average rerank latency (`ce_avg_rerank_ms`):** `256.77 ms`
- **p95 rerank latency (`ce_p95_rerank_ms`):** `346.04 ms`
- **Process RSS:** `432 MB`

| Configuration | Recall@5 | Precision@5 | Precision@R | MRR | nDCG@5 |
|---|---:|---:|---:|---:|---:|
| `A_no_extra_rerank` (raw RRF + dedup) | `0.7955` | `0.4545` | `0.6970` | `1.0000` | `0.8192` |
| `B_old_heuristic_reranker` | `0.7500` | `0.4364` | `0.6061` | `0.9091` | `0.7428` |
| `C_cross_encoder` (`ms-marco-MiniLM-L-6-v2`) | `0.7955` | `0.4545` | `0.7197` | `1.0000` | `0.8207` |

**Decision:** The old heuristic reranker weights degraded BGE RRF rankings (`-0.0455` Recall@5, `-0.0764` nDCG@5). Meanwhile, the cross-encoder adds `~257 ms/query` and `432 MB` RSS for only `+0.0015` nDCG@5 over clean RRF. Therefore, `hybrid_rrf` (clean gentle tie-breaker) is the default, and `cross_encoder` is available optionally via `ENGINIUM_RERANKER_MODE=cross_encoder`.

---

## 5. Controlled Optimization Experiments (`benchmark_stage1_1.mjs`)

| Experiment | Recall@5 | Precision@5 | Precision@R | MRR | nDCG@5 | Compat |
|---|---:|---:|---:|---:|---:|---:|
| `Exp1_clean_rerank_top15` | `0.7500` | `0.4364` | `0.6970` | `1.0000` | `0.7952` | `1.0000` |
| `Exp2_clean_rerank_top30` | `0.7273` | `0.4182` | `0.6970` | `1.0000` | `0.7790` | `1.0000` |
| `Exp3_top30_plus_symptom_expansion` | **`0.8182`** | **`0.4909`** | **`0.7652`** | **`1.0000`** | **`0.8506`** | **`1.0000`** |

Implemented changes:
- `ai-service/app/retrieval/query_expansion.mjs`: `expandTechnicalQuery(query)` applies 6 controlled symptom-to-component expansion rules grounded in `diagnosis.js` / `catalogueSchema.js` while leaving exact component queries unchanged.
- `ai-service/app/ranking/reranker.mjs`: `rerankCandidates` uses clean gentle tie-breaker weights + per-`document_id` deduplication; `rerankWithOptionalCrossEncoder` supports optional `cross_encoder` mode with safe fallback.
- `ai-service/app/context/assembler.mjs`: integrates `expandTechnicalQuery` and records `expanded_rules` in `retrieval_stats`.
- `ai-service/app/config/settings.mjs`: sets `keywordTopK: 25`, `semanticTopK: 25`, `hybridTopK: 25`.

---

## 6. Embedding Provider & Index Compatibility Hardening

- `ai-service/app/indexing/store.mjs`: `PersistentIndexStore.load(expectedEmbedder)` validates `provider`, `model`, `dimensions`, and `pooling` against the active embedder, preventing silent mismatch even when dimensions match (`384 == 384`).
- `ai-service/app/embeddings/provider.mjs`: `LocalTechnicalEmbedder` constructor now defaults to `DEFAULT_CONFIG.ngramEmbedding` instead of `DEFAULT_CONFIG.embedding` so direct instantiation cannot stamp `provider: 'neural'` onto an n-gram index.
- `ai-service/scripts/rollback_index.mjs`: restores backup indexes (`enginium-tech-ngram-384` by default) and prints the matching `ENGINIUM_EMBEDDING_PROVIDER` instruction.

---

## 7. Final Verification Results

| Check | Result | Notes |
|---|---|---|
| `ai-service` unit tests (`npm test`) | **36/36 passed** | 0 failed, 0 skipped |
| `ai-service` retrieval eval (`npm run evaluate`) | **Passed** | Recall@5 `0.8030`, P@5 `0.5455`, MRR `0.9545`, nDCG@5 `0.8262`, Compat `1.0`, Citations `1.0`, avg `101.23 ms`, max `1139.41 ms` |
| `evaluation/run_phase17_eval.mjs` | **Passed** | Knowledge `true` (124 docs, 6 vehicles), Retrieval `14/14` (Recall@5 `0.8182`, P@5 `0.4909`, MRR `1.0`, nDCG@5 `0.8506`, Compat `1.0`, Citations `1.0`), Safety `19/19`, Domain `17/17`, Agent `6/6`, Reliability `7/7` |
| Performance (`run_phase17_eval.mjs`) | **Passed** | `rag_sequential_25` avg `13.16 ms` (p95 `16.52 ms`), `agent_sequential_25` avg `8.90 ms` (p95 `10.47 ms`), `agent_concurrent_10_total_ms` `101.53 ms`, RSS `206.89 MB` |
| `frontend` lint (`npm run lint`) | **0 errors** | 20 pre-existing warnings, untouched |
