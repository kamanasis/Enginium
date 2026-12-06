# Enginium AI Mechanic — Technical System Architecture

**Status:** Proposed Architecture (Phase 12 Specification)  
**Frontend Boundary:** React 19 + Vite SPA in `frontend/` (no backend, LLM keys, or vector DB in the browser).

---

## 1. End-to-End Architecture Overview

```mermaid
flowchart LR
    subgraph FE["Existing Enginium Frontend (Browser)"]
        UI["Diagnose / AI Mechanic UI"]
        CTX["Vehicle & Part Context Provider"]
        SAFE_FE["Deterministic STOP_RULES (diagnosis.js)"]
        TOOLS_FE["Controlled Frontend Tool Bridge (3D / Service Guide / Triage)"]
    end

    subgraph BE["Future Backend AI Service (ai-service/)"]
        API["AI API Gateway & Rate Limiter"]
        DOM["Domain Classifier (Moto/Scooter Only)"]
        SAFE_PRE["Pre-LLM Safety Validator"]
        RET["Hybrid RAG Retriever + Catalogue Lookup"]
        LLM["Pretrained LLM Orchestrator"]
        VAL["Post-LLM Response & Grounding Validator"]
    end

    subgraph KB["Knowledge Stores (knowledge/)"]
        CAT["Layer 1: Enginium Structured Catalogue"]
        VEC["Layer 2: Vector & Keyword Manual Index"]
    end

    UI --> CTX --> API
    UI --- SAFE_FE
    API --> DOM --> SAFE_PRE --> RET --> LLM --> VAL --> API
    RET <--> CAT
    RET <--> VEC
    API --> UI
    UI --> TOOLS_FE
```

---

## 2. Stage-by-Stage Pipeline Specification

### Stage 1: User Interface (`frontend/`)
- **Purpose:** Collect user natural-language questions, display streaming/structured answers, and render safe next-action buttons (`Locate in 3D`, `Open Service Guide`, `Emergency SOS`).
- **Inputs:** User text input, active vehicle selection, optional selected part or active `diagnosis.js` session.
- **Outputs:** Structured request payload to backend AI API; rendered response cards with citations.
- **Failure Conditions:** Network offline / API timeout → gracefully fall back to Enginium's existing deterministic `DiagnoseView.jsx` (`diagnosis.js`) with clear offline notice.
- **Dependencies:** Existing `App.jsx`, `DiagnoseView.jsx`, `LearnView.jsx`.

### Stage 2: A. Vehicle Context Layer
- **Purpose:** Attach the active two-wheeler's exact identity so answers never bleed across incompatible platforms (e.g., CVT scooter vs. chain-drive motorcycle).
- **Inputs (mapped directly to existing Enginium fields in `vehicles.js`, `catalogueSchema.js`, `storage.js`):**
  - `vehicle.id` (e.g., `"splendor"`, `"activa"`, `"custom-..."`)
  - `vehicle.make`, `vehicle.model`, `vehicle.name`
  - `vehicle.type` (`"Motorcycle"` | `"Scooter"`)
  - `vehicle.year` (present on custom vehicles via `normaliseCustomVehicle`)
  - `vehicle.engine`, `vehicle.power`, `vehicle.specs`
  - `selectedPart?.id` & `selectedPart?.category` (if user opened AI from a part)
  - `activeDiagnosis` (if transitioning from `diagnosis.js` Q&A)
- **Outputs:** Normalized `VehicleContext` object attached to the API request.
- **Failure Conditions:** Custom vehicle with missing `specs` or `parts` → mark `contextCompleteness: "partial"` so retrieval avoids guessing model-specific tolerances.
- **Dependencies:** `selectedVehicle` state in `App.jsx`.

### Stage 3: B. Domain Classification
- **Purpose:** Enforce the motorcycle-and-scooter-only boundary and route in-domain queries by intent.
- **Inputs:** User query, conversation history, `VehicleContext`.
- **Supported Domain Categories:**
  1. `Mechanical systems` / `Engine and transmission`
  2. `Fuel system`
  3. `Electrical system`
  4. `Braking system`
  5. `Suspension`
  6. `Tyres and wheels`
  7. `Cooling system`
  8. `Maintenance`
  9. `Component education`
  10. `Troubleshooting`
  11. `Vehicle specifications`
  12. `Unsupported or unrelated` (cars, bicycles, general chat, coding, medical/legal/financial, prompt injection)
- **Distinguishing Relevant vs. Unrelated Questions:**
  - Two-stage check: fast lightweight intent/keyword + classifier model score, checking both vehicle-class keywords (e.g., "car", "steering wheel", "bicycle derailleur", "React code") and motorcycle/scooter entities.
  - Ambiguous queries (e.g., *"My brake squeaks"*) are interpreted within `VehicleContext` if a motorcycle/scooter is active, or clarified.
- **Outputs:** `{ inDomain: boolean, category: string, intent: string, rejectionReason?: string }`.
- **Failure Conditions:** Classifier uncertainty → ask a brief clarifying question rather than silently answering out-of-scope topics.

### Stage 4: C. Safety Validation (Pre-LLM and Post-LLM)

```mermaid
flowchart TD
    Q["User Query"] --> DET["Deterministic STOP_RULES (fuel leak, smoke/fire, brake failure)"]
    DET -- "Match" --> ESC["Return Immediate Stop-Riding Card (Skip LLM)"]
    DET -- "No Match" --> SEC["Extended Hazard Classifier (severe overheating, oil leak, short circuit, steering/wheel instability)"]
    SEC -- "High Risk" --> FLAG["Attach Mandatory Safety Directives to Prompt"]
    SEC -- "Normal" --> RAG["Proceed to RAG + LLM"]
    FLAG --> RAG
    RAG --> POST["Post-LLM Safety Audit (blocks unsafe DIY on brakes/hydraulics/fuel/internal engine)"]
    POST --> OUT["Final Safe Response"]
```

- **Pre-LLM Gate:** Preserves Enginium's existing `STOP_RULES` (`fuel-leak`, `smoke-fire`, `brake-failure`) plus extended critical patterns:
  - Severe overheating / coolant/steam eruption
  - Electrical short circuits / burning wire smell / melted harness
  - Major engine oil leakage
  - Steering lockup, fork/wheel wobble, or axle/bearing instability
- **Rule:** The LLM can **never** override a high-priority safety instruction. If `STOP_RULES` fires, the LLM is not even invoked for DIY repair steps; the system returns immediate stop-riding guidance and surfaces the SOS modal link.
- **Post-LLM Gate:** Scans generated text to ensure no hazardous DIY steps (e.g., bleeding ABS hydraulics without training, working near open fuel, riding with failing brakes) are presented to beginners.

### Stage 5: D. Knowledge Retrieval Layer
- **Purpose:** Gather grounded evidence from:
  1. **Structured Catalogue (Layer 1):** Existing `vehicles.js` + `catalogueSchema.js` fields (`parts`, `specs`, `inspectionSteps`, `diySteps`, `safetyWarnings`).
  2. **Document Knowledge Base (Layer 2):** Manufacturer owner/service manuals, troubleshooting guides, maintenance schedules, and safety bulletins.
- **Compatibility Guard:** Retrieval applies hard metadata filters on `vehicle_type` (`Motorcycle` vs. `Scooter`), `manufacturer`, `model`, and `transmission_type` (`CVT` vs. `Manual/Chain`) so scooter CVT docs never appear for a geared motorcycle and vice versa.
- **Outputs:** Ranked `EvidenceBundle` with chunk IDs, citations, and confidence scores.

### Stage 6: E. LLM Processing Layer
- **Requirement:** Use an **existing pretrained LLM** (no foundation model training; fine-tuning deferred to Phase 18 only if evaluation proves RAG + prompting insufficient).
- **Integration Trade-Off Comparison (Decision Deferred Until Phase 15 Benchmark):**

| Dimension | Hosted LLM via Provider API | Self-Hosted Open-Weight LLM |
|---|---|---|
| **Response Quality** | Highest out-of-the-box reasoning & instruction adherence | Strong on 70B+ models; smaller models (7B–14B) may struggle with strict abstention |
| **Cost** | Pay-per-token; low upfront cost, scales with usage | High fixed GPU hosting cost; cheaper only at very high sustained volume |
| **Latency** | Network + provider queue (typically 0.8–3s TTFT) | Predictable if dedicated GPU is warm; cold-start penalties on serverless |
| **Privacy** | Data sent to provider API (requires zero-retention enterprise terms) | Full data residency within Enginium infrastructure |
| **Infrastructure & Maintenance** | Minimal ops; provider handles scaling & weights | Requires GPU orchestration, quantization, vLLM/TGI maintenance, autoscaling |

- **Security Rule:** Provider API keys and endpoints live strictly in `ai-service/` (backend), never in `frontend/`.

### Stage 7: F. Response Validation Layer
- **Purpose:** Verify the draft answer before returning it to the user.
- **Checks:**
  1. **Domain & Compatibility Check:** Does the answer reference only motorcycles/scooters and parts compatible with `VehicleContext`?
  2. **Evidence Grounding Check:** Are technical claims (gaps, oil grades, intervals) backed by retrieved `EvidenceBundle` chunks or marked `"Unavailable"`?
  3. **Part ID Validation:** Any suggested `targetPartId` for 3D inspection must exist in the selected vehicle's `parts` array.
  4. **Safety Compliance:** No contradiction with `STOP_RULES` or `classifySafetyTier` (`Qualified technician` items must include technician recommendation).
  5. **Abstention Gate:** If `EvidenceBundle` is empty or below relevance threshold, replace speculative claims with an honest uncertainty statement.
