# Persistent Indexing & Storage (`app/indexing/store.mjs`)

- **Selected Store:** Local persistent JSON vector + BM25 store (`storage/vector_index.json`, `storage/bm25_index.json`, `storage/index_manifest.json`).
- **Why Selected:** At `390` chunks (~1.5 MB), a lightweight local persistent store provides exact cosine similarity + BM25 search with zero database daemon overhead and 100% reproducibility.
- **Capabilities:** Manifest tracking (index version, SHA-256 content checksum, embedding model & dimensions, chunking config, counts), embedding-mismatch guard on `load()`, full rebuild (`npm run build-index`), and stale document deletion (`deleteDocument(documentId)`).
