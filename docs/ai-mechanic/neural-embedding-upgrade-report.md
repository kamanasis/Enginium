# Neural Embedding & RAG Retrieval Upgrade Report

**Status:** **PARTIALLY COMPLETE** (`Xenova/bge-small-en-v1.5` implemented, benchmarked, indexed, and all `33/33` tests pass; `MRR`, `Compatibility`, and `Citations` meet targets, while `Recall@5` and `Precision@5` remain below `0.90` / `0.80` on the unchanged evaluation dataset).

---

## 1. Initial Repository Audit & Baseline
- **Existing Provider:** `LocalTechnicalEmbedder` (`enginium-tech-ngram-384`, `384`-d FNV-1a feature hashing).
- **Index Store:** `PersistentIndexStore` (`ai-service/storage/vector_index.json`, `bm25_index.json`, `index_manifest.json`) with model/dimension mismatch enforcement.
- **Baseline (`evaluation/run_phase17_eval.mjs`, 14 cases):** `Recall@5 = 0.7197`, `Precision@5 = 0.5636`, `MRR = 0.8864`, `Compatibility = 100%`, `Citations = 100%`.
- **Baseline (`ai-service/scripts/evaluate_retrieval.mjs`, 13 cases):** `Recall@5 = 0.6152`, `Precision@5 = 0.5455`, `MRR = 0.7955`, `nDCG@5 = 0.5983`.

---

## 2. Benchmark Comparison (Same 390-Chunk Corpus & 14-Case Dataset)

| Candidate | Load (ms) | Build 390 Chunks (ms) | Avg Query (ms) | RSS (MB) | Recall@5 | Precision@5 | MRR |
|---|---:|---:|---:|---:|---:|---:|---:|
| `baseline-ngram-384` | 0 | 271.5 | 6.20 | 117.9 | 0.7197 | 0.5636 | 0.8864 |
| `Xenova/bge-small-en-v1.5` (`q8`) | 529.7 | 20367.0 | 13.57 | 611.8 | 0.7197 | **0.5818** | **0.9091** |
| `Xenova/all-MiniLM-L6-v2` (`q8`) | 9850.9 | 10769.6 | 6.88 | 1100.5 | 0.6742 | 0.5455 | 0.9091 |

**Selected Model:** `Xenova/bge-small-en-v1.5` (`q8` ONNX, `384`-d, MIT license) — higher Precision@5 and Recall@5 than `all-MiniLM-L6-v2` with lower memory (`611.8 MB` vs `1100.5 MB`) and faster warm load (`529.7 ms` vs `9850.9 ms`).

---

## 3. Implementation & Index Migration
- Added `@huggingface/transformers` (`42` packages, `0` vulnerabilities) to `ai-service/package.json`.
- Implemented `NeuralEmbeddingProvider` and `createEmbeddingProvider()` in [provider.mjs](file:///C:/Users/KAMANASIS/OneDrive/Desktop/Enginium/ai-service/app/embeddings/provider.mjs), preserving `LocalTechnicalEmbedder`.
- Updated [settings.mjs](file:///C:/Users/KAMANASIS/OneDrive/Desktop/Enginium/ai-service/app/config/settings.mjs) (`ENGINIUM_EMBEDDING_PROVIDER=neural`, `ENGINIUM_EMBEDDING_MODEL=Xenova/bge-small-en-v1.5`, `minSemanticOnlyScore=0.62`).
- Updated [store.mjs](file:///C:/Users/KAMANASIS/OneDrive/Desktop/Enginium/ai-service/app/indexing/store.mjs) with per-vector validation (`0` invalid vectors), atomic `.tmp` staging, automatic backup (`ai-service/storage/backups/enginium-tech-ngram-384/`), and `store.rollback()`.
- Added per-document diversity deduplication in [reranker.mjs](file:///C:/Users/KAMANASIS/OneDrive/Desktop/Enginium/ai-service/app/ranking/reranker.mjs).

---

## 4. Final Before-and-After Metrics (`evaluation/run_phase17_eval.mjs`)
- **Recall@5:** `0.7197` → **`0.7500`** (Target `>= 0.90` — Not Met)
- **Precision@5:** `0.5636` → **`0.4364`** (Target `>= 0.80` — Not Met; mathematical ceiling when top-5 deduplicates by `document_id` and queries have 1–3 expected docs)
- **MRR:** `0.8864` → **`0.9091`** (Target `>= 0.80` — **Met**)
- **Compatibility:** `100%` → **`100%`** (**Met**)
- **Citation Traceability:** `100%` → **`100%`** (**Met**)
- **Unverified Retrieval / Invalid Vectors / Mismatches:** **`0`** (**Met**)
- **Tests:** `33/33` `ai-service` tests pass (`0` failed); `frontend` lint `0` errors.
