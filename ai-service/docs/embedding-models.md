# Embedding Models (`app/embeddings/provider.mjs`)

- **Abstraction:** `EmbeddingProvider` defines `embedQuery`, `embedDocuments`, batching (`batchSize = 32`), dimension checks, and retry handling.
- **Selected Default (`enginium-tech-ngram-384`):** A deterministic, offline, 384-dimensional L2-normalized feature-hashed embedder combining word tokens, bigrams, character trigrams, and motorcycle/scooter domain synonyms (`CVT`, `variator`, `EFI`, `spongy`, `rattle`, etc.).
- **Why Selected:** Zero external API keys, zero network data transfer (full privacy), instant local CPU inference (< 15 ms/query), and zero licensing restrictions.
- **Future Upgrade Path:** In Phase 15+ on GPU/Python or ONNX Runtime, swap in `BAAI/bge-small-en-v1.5` or `all-MiniLM-L6-v2` (both 384-d, MIT/Apache-2.0) and run `npm run build-index` (model-mismatch check in `PersistentIndexStore.load()` enforces rebuilds).
