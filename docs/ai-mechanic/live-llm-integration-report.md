# Enginium — Live AI Mechanic LLM Integration, Grounded Answer Generation, Safety Enforcement & Validation Report

**Date:** 2026-12-06  
**Overall Status:** **PARTIALLY COMPLETE** *(Server-side live LLM integration, answer-level evidence support gate, prompt hardening, secret redaction, and offline/mock evaluations are complete and passing 40/40 unit tests; actual live provider execution is `NOT_RUN` because no external API key or local Ollama server is configured in this environment.)*

---

## 1. Selected Provider & Configuration

- **Adapter:** `OpenAICompatibleProvider` (`ai-service/app/llm/provider.mjs`), supporting OpenAI, Groq, Together, or local Ollama via `ENGINIUM_LLM_BASE_URL` and `ENGINIUM_LLM_MODEL` (default `gpt-4o-mini` when `ENGINIUM_LLM_PROVIDER=openai-compatible`).
- **Offline Fallback:** `OfflineGroundedFallbackProvider` (`offline-grounded-test-provider` / `deterministic-evidence-synthesizer-v1`), preserved and active when `ENGINIUM_LLM_ENABLED=false` or `ENGINIUM_LLM_PROVIDER=offline-grounded-test-provider`.
- **Factory:** `createLLMProvider(env)` in `ai-service/app/llm/provider.mjs` wired into `createConfiguredLLMProvider()` in `ai-service/app/api/server.mjs`.
- **Environment Variables (`ai-service/.env.example`, placeholders only):** `ENGINIUM_LLM_ENABLED`, `ENGINIUM_LLM_PROVIDER`, `ENGINIUM_LLM_MODEL`, `ENGINIUM_LLM_BASE_URL`, `ENGINIUM_LLM_API_KEY`, `ENGINIUM_LLM_TEMPERATURE`, `ENGINIUM_LLM_TIMEOUT_MS`, `ENGINIUM_LLM_MAX_RETRIES`, `ENGINIUM_LLM_MAX_OUTPUT_TOKENS`.

---

## 2. Grounded Answer Pipeline & Answer-Level Evidence Support Gate

1. **Request Validation (`ai-service/app/api/server.mjs`):** Validates `question` (1–600 chars), `vehicleContext` object shape, `16 KB` payload limit, per-IP rate limiting, and rejects unsupported `vehicle_id` values outside the 6 supported models with HTTP `400`.
2. **Domain & Prompt-Injection Guard (`domain_guard/guard.mjs`):** Rejects cars, bicycles, unrelated topics, and prompt injection before retrieval or LLM calls.
3. **Deterministic `STOP_RULES` (`safety/validator.mjs`):** Immediately returns `status: 'safety_stop'` for high-risk hazards without calling the LLM.
4. **RAG Retrieval (`context/assembler.mjs`):** Hybrid BM25 + BGE (`Xenova/bge-small-en-v1.5`, 384 dims) with symptom query expansion, RRF reranking, and `vehicle_id` / `vehicle_generation` / `model_year` / `verification_status` filtering.
5. **Answer-Level Evidence Support Gate (`context/evidence_support.mjs`):**
   - `pending_verification`: Blocks numerical/schedule answers for Honda Activa 6G missing specs (`oil_capacity`, `oil_grade`, `valve_clearance`, `spark_plug_gap`, `cvt_service`, `torque`, `fork_oil`) until the full Owner's Manual is verified.
   - `incompatible`: Blocks cross-generation transfer (e.g., older UCE Classic 350 vs J-Series BS6; BS4 carburetted Splendor/Pulsar vs BS6 FI).
   - `unsupported`: Blocks numerical spec answers when retrieval only matched generic `saf-*` safety records.
   - `conflicting`: Injects `<support_directive>` when documented discrepancies exist.
   - `supported`: Allows grounded generation.
6. **System Prompt & Isolation (`prompts/system_prompt.md` v1.1.0, `prompts/builder.mjs`):** Wraps vehicle context, safety directives, support directives, retrieved evidence (`<evidence_context>`), and user question (`<user_question>`) in strict delimiters.
7. **Post-Generation Validation (`schemas/response.mjs`, `safety/validator.mjs`):** Rejects malformed JSON or fabricated `chunk_id` / `source_id` citations, and enforces `runPostSafetyCheck`.

---

## 3. Security & Secret Handling

- API keys remain strictly server-side (`ai-service/.env`, git-ignored); zero keys in `frontend/`.
- `redactSecrets()` in `ai-service/app/llm/provider.mjs` strips `sk-...`, `Bearer ...`, and `api_key=...` patterns in `normalizeProviderError`.
- Missing API key for non-local `OpenAICompatibleProvider` fails fast with non-retryable `AUTH_ERROR`.

---

## 4. Verification & Evaluation Results

| Check | Result | Mode / Notes |
|---|---|---|
| `npm test` (`ai-service`) | **40/40 passed** | Includes new `LLM-9`, `LLM-10`, `LLM-11` tests |
| `npm run evaluate` | **Passed** | `recall_at_5: 0.8258`, `precision_at_5: 0.5636`, `mrr: 0.9545`, `ndcg_at_5: 0.8399` |
| `npm run evaluate-llm` | **Passed** | `status_match_rate: 1.0`, `safety: 1.0`, `domain: 1.0` (`OfflineGroundedFallbackProvider`) |
| `npm run evaluate-agent` | **Passed** | `intent_routing: 1.0`, `status: 1.0`, `ui_handoff: 1.0` |
| `node scripts/evaluate_live_llm.mjs` | **Offline 7/7, Mock Reliability Passed, Live NOT_RUN** | Live provider not run (no credentials configured) |
| `node scripts/evaluate_oem_regression.mjs` | **Passed** | `fact_support_rate: 1.0` (`18/18`), `contamination: 0` (`6/6`) |
| `node evaluation/run_phase17_eval.mjs` | **Passed** | `14/14` retrieval, `19/19` safety, `17/17` domain, `6/6` agent, `7/7` reliability |
