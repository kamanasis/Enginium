# Production Architecture (`docs/ai-mechanic/production-architecture.md`)

```mermaid
flowchart LR
    U["User Browser"] --> FE["Enginium React/Vite Frontend (frontend/)"]
    FE -- "HTTPS POST /v1/ai-mechanic/agent" --> API["Hardened AI Service API (ai-service/app/api/server.mjs)"]
    API --> AUTH["CORS Allowlist, Rate Limiter & Auth Boundary (Accounts Deferred)"]
    AUTH --> AGT["Agent Orchestrator (app/agent/orchestrator.mjs)"]
    AGT --> TOOLS["Approved Tool Registry (app/tools/registry.mjs)"]
    TOOLS --> RAG["Phase 14 RAG Engine (app/context/assembler.mjs)"]
    RAG <--> VEC["Persistent Vector & BM25 Index (ai-service/storage/)"]
    RAG <--> KB["Validated Knowledge Base (knowledge/)"]
    AGT --> LLM["Pretrained LLM Provider (app/llm/provider.mjs)"]
    LLM --> VAL["Response & Safety Validation (response.mjs + validator.mjs)"]
    VAL --> FE
    API --> MON["Structured Telemetry & Metrics (/v1/ai-mechanic/metrics)"]
```

- **Frontend:** Static React 19 + Vite SPA (`frontend/dist/`), zero LLM secrets.
- **Backend AI Service:** Node.js `v24.18.0` ESM service (`ai-service/app/api/server.mjs`), owning secrets, RAG, tools, and safety gates.
- **Data Storage:** Local browser `localStorage` for user garage/history; `knowledge/` + `ai-service/storage/` for read-only approved technical data. No central user database is provisioned yet (`REQUIRES USER APPROVAL`).
