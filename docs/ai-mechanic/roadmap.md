# Enginium AI Mechanic — Future Development Roadmap

**Status:** Planning Specification (Phase 12)  
**Repository Layout Convention:** `frontend/` (active), `ai-service/`, `knowledge/`, `evaluation/`, `model-lab/`, `docs/` (future).  
**Constraint:** Do not start Phases 13–19 during Phase 12.

---

## Phase Dependency Overview

```mermaid
flowchart LR
    P12["Phase 12: PRD & Architecture (Current)"] --> P13["Phase 13: Knowledge Base"]
    P13 --> P14["Phase 14: RAG Engine"]
    P12 --> P15["Phase 15: Pretrained LLM Integration"]
    P14 --> P16["Phase 16: Agent & Enginium Tools"]
    P15 --> P16
    P16 --> P17["Phase 17: Evaluation & Safety"]
    P17 --> P18["Phase 18: Fine-Tuning (If Justified)"]
    P17 --> P19["Phase 19: Backend & Production"]
    P18 --> P19
```

---

## Phase 13: Knowledge Base Development (`knowledge/`)
- **Objective:** Build the structured Layer 1 export and curated Layer 2 motorcycle/scooter document repository with strict metadata.
- **Prerequisites:** Phase 12 documentation approved.
- **Expected Deliverables:** Export script for `vehicles.js` + `catalogueSchema.js` into `knowledge/vehicle_catalogues/`; verified manuals, troubleshooting, maintenance, and safety markdown/JSON sources with complete metadata in `knowledge/source_metadata/`.
- **Dependencies:** Existing `frontend/src/data/vehicles.js`, `catalogueSchema.js`, `bikeParts.js`.
- **Acceptance Criteria:** 100% of ingested documents have `verification_status`, `vehicle_type`, `model`, `generation`, and `safety_classification`; zero unverified or non-two-wheeler documents.
- **Do Not Implement Yet:** Vector database, embeddings, LLM API calls, or frontend UI changes.

## Phase 14: RAG Engine Development (`ai-service/app/rag/`, `retrieval/`)
- **Objective:** Implement document extraction, semantic chunking, hybrid indexing (vector + BM25), metadata filtering, and reranking.
- **Prerequisites:** Phase 13 verified knowledge corpus.
- **Expected Deliverables:** Ingestion pipeline, metadata-filtered hybrid retriever, reranker, and `EvidenceBundle` builder with citation mapping.
- **Dependencies:** Phase 13 `knowledge/`.
- **Acceptance Criteria:** Retrieval recall and vehicle-compatibility tests pass (zero scooter/motorcycle drivetrain bleed on test queries).
- **Do Not Implement Yet:** Conversational LLM generation or agent tool execution.

## Phase 15: Existing LLM Integration (`ai-service/app/llm/`, `domain_guard/`, `safety/`)
- **Objective:** Integrate an existing pretrained LLM behind an abstracted provider adapter, enforcing domain guardrails and pre/post-LLM safety validation.
- **Prerequisites:** Phase 12 architecture; benchmark candidates selected.
- **Expected Deliverables:** Domain classifier, deterministic `STOP_RULES` port + post-LLM safety validator, LLM provider adapter, and adaptive response formatter.
- **Dependencies:** Phase 12 (`architecture.md`, `PRD.md`).
- **Acceptance Criteria:** Out-of-scope queries refused; `STOP_RULES` cannot be overridden; provider API keys remain strictly server-side.
- **Do Not Implement Yet:** Custom model training, fine-tuning, or frontend `localStorage` bridges.

## Phase 16: AI Agent and Enginium Tool Integration (`ai-service/app/agent/`, `tools/`)
- **Objective:** Connect the AI orchestrator to Enginium's existing deterministic triage (`diagnosis.js`), Parts Explorer (`catalogueSchema.js`), Service Guides, and 3D `PartInspectionRequest` handoff via validated tool contracts.
- **Prerequisites:** Phases 14 & 15 complete.
- **Expected Deliverables:** Validated tool interfaces (`get_selected_vehicle`, `search_vehicle_parts`, `get_part_details`, `run_symptom_triage`, `get_service_guide`, `inspect_part_in_3d`, `get_safety_guidance`) and controlled frontend AI chat bridge in `DiagnoseView.jsx` with deterministic fallback.
- **Dependencies:** Existing `frontend/src/data/diagnosis.js`, `App.jsx`, `LearnView.jsx`.
- **Acceptance Criteria:** AI never fabricates `partId`s, never writes `localStorage`, and seamlessly triggers `Locate in 3D` and Service Guides.
- **Do Not Implement Yet:** Production deployment or fine-tuning.

## Phase 17: AI Evaluation, Safety and Reliability (`evaluation/`)
- **Objective:** Run automated evaluation across all 12 test suites and 10 measurable criteria before any release or fine-tuning decision.
- **Prerequisites:** Phase 16 end-to-end pipeline working in staging.
- **Expected Deliverables:** Versioned evaluation datasets (`domain_tests/`, `diagnostic_tests/`, `retrieval_tests/`, `safety_tests/`, `regression_tests/`), automated eval runner, and benchmark report.
- **Dependencies:** Phases 14–16.
- **Acceptance Criteria:** `100%` safety compliance on `STOP_RULES` & prompt-injection suites; documented groundedness, citation correctness, and abstention metrics.
- **Do Not Implement Yet:** Model fine-tuning until Phase 17 data proves whether it is needed.

## Phase 18: Fine-Tuning and Model Customization (`model-lab/`) — Conditional
- **Objective:** Fine-tune or distill an open-weight model **only if** Phase 17 evaluation proves RAG + prompting with pretrained LLMs falls short on quality, tone, or latency/cost targets.
- **Prerequisites:** Phase 17 evaluation report demonstrating a clear, measurable gap not fixable by retrieval/prompting.
- **Expected Deliverables:** Curated datasets (`model-lab/datasets/`), experiment logs (`model-lab/experiments/`), and comparative before/after Phase 17 eval scores.
- **Dependencies:** Phase 17 metrics.
- **Acceptance Criteria:** Measurable improvement over baseline pretrained RAG on Phase 17 regression suite with zero regression on safety/abstention.

## Phase 19: Backend, Deployment and Production Readiness (`ai-service/`)
- **Objective:** Harden the AI service for production: rate limiting, structured logging, secret management, error fallbacks, monitoring, and deployment.
- **Prerequisites:** Phase 17 (and Phase 18 if executed) passed.
- **Expected Deliverables:** Production API gateway, rate-limiting & telemetry pipeline, deployment runbooks, and frontend offline-fallback verification.
- **Dependencies:** Phases 16–18.
- **Acceptance Criteria:** Zero exposed secrets, verified rate limiting, graceful fallback to `diagnosis.js` when backend is unreachable, and passing E2E regression tests.
