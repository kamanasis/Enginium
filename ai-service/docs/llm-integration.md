# LLM Integration & API Boundary (`app/llm/`, `app/api/`)

- **Provider Abstraction (`app/llm/provider.mjs`):** `LLMProvider` exposes `generateResponse()`, `generateStructuredResponse()`, `streamResponse()`, `getModelInfo()`, `timeoutMs`, `maxRetries`, `AbortSignal` cancellation, and `normalizeProviderError()`.
- **RAG-to-LLM Pipeline (`app/llm/pipeline.mjs`):** `askAIMechanic()` executes Domain Guard → Pre-LLM `STOP_RULES` → Phase 14 `retrieveEvidencePackage()` → Insufficient-Evidence Abstention → Prompt Construction → LLM Structured Generation → `validateStructuredResponse()` → Post-LLM Safety Check.
- **API Boundary (`app/api/server.mjs`):** Exposes `GET /health` and `POST /v1/ai-mechanic/chat` on `127.0.0.1:8787` with CORS, sliding-window rate limiting (`30 req/min`), 16 KB payload limit, and secret-free error responses. Frontend never holds API keys or calls providers directly.
