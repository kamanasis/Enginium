# Embedding Models (`ai-service/app/embeddings/provider.mjs`)

- **Abstraction:** `EmbeddingProvider` defines `embedQuery`, `embedDocuments`, batching (`batchSize = 16`), dimension validation, and retry handling.
- **Active Default (`neural` — `Xenova/bge-small-en-v1.5`):**
  - **Runtime:** `@huggingface/transformers` (ONNX `q8` quantized, CPU inference, zero external API calls after initial cache download).
  - **Config:** `384` dimensions, `cls` pooling, L2-normalized, BGE query prefix (`"Represent this sentence for searching relevant passages: "`), MIT license.
  - **Performance (15.27 GB RAM, 12-core CPU):** Warm load `529.7 ms`, 390-chunk index build `20.37 s`, sequential RAG P95 `13.20 ms`, process RSS `202.73 MB`.
- **Preserved Fallback (`ngram` — `enginium-tech-ngram-384`):**
  - Set `ENGINIUM_EMBEDDING_PROVIDER=ngram` to use the deterministic local n-gram embedder; rollback index via `store.rollback('enginium-tech-ngram-384')`.
