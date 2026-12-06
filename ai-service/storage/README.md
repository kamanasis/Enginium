# Index Storage (`ai-service/storage/`)

This directory holds generated local persistent retrieval indexes:
- `vector_index.json` — L2-normalized 384-d embeddings + chunk metadata
- `bm25_index.json` — Inverted term frequencies and document-length statistics
- `index_manifest.json` — Index version, embedding model/dimensions, chunking config, and SHA-256 content checksum

Generated indexes are reproducible from `knowledge/` via:
```bash
npm run build-index
```
Do not manually edit generated index files. Rebuild whenever `knowledge/` or the embedding model changes.
