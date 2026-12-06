# Enginium AI Service — Phase 14 & 15 (RAG + Pretrained LLM)

**Status:** Phase 14 (RAG Engine) & Phase 15 (Pretrained LLM Integration) Complete  
**Runtime:** Node.js `v24.18.0` ESM (`node:test`, zero external npm dependencies)  
**Scope:** Motorcycles and scooters only (English), reading Phase 13 `knowledge/`.

---

## Quick Commands (run inside `ai-service/`)
```bash
npm run validate-knowledge   # Phase 13 knowledge validation gate
npm run build-index          # Build persistent vector + BM25 indexes
npm test                     # Run all Phase 14 + Phase 15 automated tests
npm run evaluate             # Run Phase 14 retrieval benchmark
npm run evaluate-llm         # Run Phase 15 end-to-end LLM pipeline evaluation
npm run start-api            # Start isolated backend API on 127.0.0.1:8787
```

## Server-Side Environment Variables (Optional Live LLM)
- `ENGINIUM_LLM_PROVIDER`: `openai-compatible` (or default `offline-grounded-test-provider`)
- `ENGINIUM_LLM_MODEL`: e.g. `gpt-4o-mini` or local Ollama model tag
- `ENGINIUM_LLM_BASE_URL`: e.g. `https://api.openai.com/v1` or `http://127.0.0.1:11434/v1`
- `ENGINIUM_LLM_API_KEY`: server-side secret (never expose in `frontend/`)

## Documentation
- Phase 14: [Ingestion](docs/ingestion.md), [Chunking](docs/chunking.md), [Embeddings](docs/embedding-models.md), [Indexing](docs/indexing.md), [Retrieval](docs/retrieval.md), [Evaluation](docs/evaluation.md)
- Phase 15: [Provider Selection](docs/llm-provider-selection.md), [LLM Integration](docs/llm-integration.md), [Prompt Design](docs/prompt-design.md), [Response Schema](docs/response-schema.md), [Safety Integration](docs/safety-integration.md), [Cost & Performance](docs/cost-and-performance.md), [LLM Evaluation](docs/llm-evaluation.md)
