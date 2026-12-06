# Enginium AI Mechanic — Future Data & Backend Requirements

**Status:** Conceptual Specification Only (Phase 12)  
**Target Directory (Future Phase 19):** `ai-service/`  
**Constraint:** No backend, database, or external API is implemented in Phase 12, and no database vendor is selected prematurely.

---

## 1. Future Backend Component Architecture

```mermaid
flowchart LR
    FE["Enginium Frontend (Browser)"] -- "HTTPS + JSON" --> GW["API Gateway & Rate Limiter"]
    GW --> ORCH["AI Orchestrator (ai-service/app/)"]
    ORCH --> DOM["Domain Guard (domain_guard/)"]
    ORCH --> SAFE["Safety Validator (safety/)"]
    ORCH --> RET["Hybrid Retriever (rag/ + retrieval/)"]
    ORCH --> LLM_GW["LLM Provider Adapter (llm/)"]
    ORCH --> VAL["Response & Citation Validator"]
    RET <--> VDB["Vector & Keyword Index"]
    RET <--> EMB["Embedding Service"]
    ORCH --> LOG["Structured Telemetry & Audit Logs"]
```

---

## 2. Required Backend Capabilities

| Capability | Responsibility | Key Constraints |
|---|---|---|
| **AI API Endpoint** | Expose versioned REST/SSE endpoint (e.g., `POST /v1/ai-mechanic/chat`) | Strict JSON schema validation; CORS locked to Enginium frontend origin |
| **Conversation Management** | Maintain bounded multi-turn context window for follow-up questions | Ephemeral session ID; trim old turns to control token cost and prevent prompt drift |
| **Vehicle Context Handling** | Validate incoming `VehicleContext` against canonical vehicle/part schemas | Never trust arbitrary client-supplied instructions inside vehicle fields |
| **Domain Classification** | Enforce motorcycle/scooter-only policy before retrieval/LLM | Block cars, bicycles, general chat, and prompt-injection attempts |
| **Safety Validation** | Run deterministic `STOP_RULES` + hazard checks pre- and post-LLM | Must remain independent of LLM weights; cannot be disabled via API params |
| **Knowledge Retrieval** | Execute Layer 1 catalogue lookup + Layer 2 hybrid vector/BM25 retrieval | Hard metadata filtering by `vehicle_type`, `model`, `generation`, `verification_status` |
| **Embedding Service** | Generate query embeddings matching the offline index model | Same embedding model & dimension for ingestion and query |
| **Vector Storage** | Store technical manual chunks with filterable metadata | Must support pre-filtering on `verification_status`, `vehicle_type`, and `vehicle_model` *(vendor TBD in Phase 14)* |
| **LLM Provider Integration** | Abstracted adapter for hosted API or self-hosted open-weight model | **Provider API keys & secrets stored strictly on server env/secret manager — NEVER in `frontend/`** |
| **Response Validation** | Verify domain adherence, citation presence, valid `partId`s, and safety alignment | Trigger abstention if evidence is missing |
| **Source Citation** | Attach `document_title`, `page_or_section`, and `verification_status` to responses | Only cite chunks actually present in the prompt's `EvidenceBundle` |
| **Logging & Monitoring** | Track latency, token usage, retrieval hit-rate, safety triggers, and errors | Redact PII; do not log sensitive user identifiers |
| **Rate Limiting** | Per-IP / per-session request quotas and max input length caps | Protect against abuse and runaway LLM API costs |
| **Error Handling** | Graceful HTTP 429 / 503 responses | Frontend falls back cleanly to deterministic `diagnosis.js` triage |

---

## 3. Data Retention, Privacy & Security Requirements

### What Should Be Stored
- Anonymized/pseudonymized diagnostic telemetry (domain category, safety rule trigger counts, retrieval latency, abstention rate) for quality monitoring and Phase 17 evaluation.
- Versioned knowledge-base documents, chunk metadata, and evaluation datasets.

### What Should NOT Be Retained Unnecessarily
- Raw user free-text conversations beyond the active session (unless explicit user opt-in for feedback review is added later).
- Personal contact details, phone numbers, precise GPS locations, or registration plates.
- User's `localStorage` service history or custom garage data (remains local in the browser unless a future explicit sync feature is designed).

### Security Controls
1. **Zero frontend secrets:** No LLM API keys, vector DB credentials, or embedding service tokens in `frontend/` or Vite `VITE_*` env vars.
2. **Input sanitization:** Strip control characters and enforce max character limits on user messages and custom vehicle names before prompt assembly.
3. **Prompt-injection isolation:** Separate system instructions, retrieved manual text, and untrusted user input into distinct message roles/delimiters.
4. **Transport security:** HTTPS/TLS only in production.
