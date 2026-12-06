# Enginium AI Mechanic — Product Requirements Document (PRD)

**Status:** Architecture & Specification Only (Phase 12)  
**Scope:** Motorcycles and Scooters Only (English Initial Release)  
**Implementation Status:** Not yet implemented — this document defines the blueprint for Phases 13–19.

---

## 1. Confirmed Product Decisions

| Decision | Confirmed Direction |
|---|---|
| Product | Enginium AI Mechanic |
| Vehicle scope | Motorcycles and scooters only |
| Cars | Strictly out of scope |
| Bicycles | Strictly out of scope |
| Initial language | English only |
| LLM strategy | Existing pretrained LLM (no foundation model training) |
| Fine-tuning | Deferred; considered only in Phase 18 if evaluation data justifies it |
| Knowledge strategy | Domain-specific motorcycle/scooter knowledge base with RAG |
| Initial development | Architecture and documentation only (Phase 12) |
| Existing diagnosis system | Preserve deterministic `diagnosis.js` triage and integrate alongside AI |
| Existing frontend | Preserve existing design, navigation, 3D viewer, and workflows |

---

## 2. Current State vs. Proposed Future State

| Capability | Current Status in Enginium | Planned Future Role |
|---|---|---|
| Deterministic symptom triage (`frontend/src/data/diagnosis.js`, `DiagnoseView.jsx`) | **Existing & Working** | Preserved as fast rule-based fallback and safety-first triage layer |
| `STOP_RULES` safety escalation (fuel leak, smoke/fire, brake failure) | **Existing & Working** | Preserved as mandatory deterministic pre-LLM and post-LLM safety gate |
| 6-vehicle normalized catalogue (`vehicles.js`, `catalogueSchema.js`) | **Existing & Working** | Reused directly as Structured Knowledge (Layer 1) |
| 3D Inspection Handoff (`PartInspectionRequest`, `LearnView.jsx`, `BikeBlueprintViewer.jsx`) | **Existing & Working** | Invoked via controlled `inspect_part_in_3d` tool interface |
| Service Guide checklists & `localStorage` persistence (`storage.js`) | **Existing & Working** | Read/linked via `get_service_guide` (LLM never writes `localStorage` directly) |
| Conversational AI Mechanic, RAG retrieval, LLM backend | **Does Not Exist Yet** | Specified in Phases 12–19 |

---

## 3. A. Product Vision

### What Enginium AI Mechanic Is
Enginium AI Mechanic is a domain-locked, safety-first conversational technical assistant for **motorcycle and scooter owners**. Unlike a general-purpose chatbot that guesses answers from unverified internet text, Enginium AI Mechanic combines:
1. **The user's active vehicle context** (make, model, engine type, transmission type, and catalogue parts).
2. **Verified motorcycle and scooter documentation** retrieved via Retrieval-Augmented Generation (RAG).
3. **Enginium's existing deterministic safety rules, 3D parts viewer, and Service Guides.**

### User Problems Solved
- **Mechanical terminology gap:** Beginners do not know whether a clicking noise is a starter relay, valve tappet, or CVT variator roller. The AI translates plain-English descriptions into clear explanations.
- **Model confusion:** General chatbots mix up car advice, 2-stroke vs. 4-stroke rules, or motorcycle chain advice on a CVT scooter. Enginium AI Mechanic filters knowledge strictly to the selected two-wheeler.
- **Unsafe DIY attempts:** Owners often do not know when a symptom (spongy brakes, fuel smell, thick smoke) means *"stop riding immediately"* rather than *"try tightening a bolt"*.
- **Disconnected tools:** Owners read advice in one place and cannot visualize where the part sits on their bike. Enginium AI Mechanic links directly to Enginium's 3D viewer and Service Guides.

### What the AI Should and Should Not Do
- **Should:** Explain concepts simply, ask clarifying follow-up questions, cite verified sources, respect vehicle compatibility, surface safety warnings prominently, recommend qualified technicians for hazardous/internal work, and abstain when evidence is missing.
- **Should Not:** Answer non-two-wheeler questions (cars, bicycles, coding, medical/legal/financial topics), invent OEM torque/clearance numbers, present possibilities as confirmed diagnoses, bypass `STOP_RULES`, or directly mutate `localStorage`, vehicle records, or the 3D scene.

---

## 4. B. Target Users

| User Group | Characteristics | Primary Needs from AI Mechanic |
|---|---|---|
| **1. Beginner Vehicle Owners** | Little/no mechanical vocabulary; anxious about noises or warning signs | Plain-English explanations, clear "is it safe to ride?" guidance, non-intimidating visual inspection steps, clear mechanic escalation |
| **2. Regular Commuters** | Daily motorcycle or scooter riders (e.g., Splendor Plus, Activa 6G) | Fast symptom triage, understanding fuel/mileage drops, knowing urgent vs. routine issues, realistic maintenance intervals |
| **3. DIY Maintenance Enthusiasts** | Comfortable with basic hand tools (oil changes, spark plugs, chain slack) | Step-by-step checks, tool lists, model-specific component differences (e.g., twin-spark DTS-i, parallel-twin, CVT), verified manual citations |
| **4. Component Learners** | Curious about how engines, brakes, or CVTs work | Educational breakdowns tied directly to interactive 3D inspection (`Locate in 3D`) |
| **5. Troubleshooting Owners** | Experiencing an active issue (hard starting, rattle, dim lights) | Structured follow-up questions, ranked possible causes, and links to Service Guides |

---

## 5. C. Core Use Cases

1. **Asking how a motorcycle engine works:** *"How does a 4-stroke single-cylinder engine work on my Hero Splendor Plus?"* → Educational explanation + link to inspect cylinder block, valves, and spark plug in 3D.
2. **Understanding a component's function:** *"What does the variator do on my Honda Activa 6G?"* → Scooter-specific CVT explanation + link to `variator-rollers` and `v-belt`.
3. **Reporting unusual engine noises:** *"My Classic 350 makes a light ticking sound when cold."* → Follow-up questions on RPM vs. road speed, leading to `valves-tappets` or `camshaft-timing` inspection guidance.
4. **Troubleshooting starting problems:** *"My Pulsar 150 cranks slowly in the morning and won't start."* → Deterministic + RAG check covering `battery`, `starter-motor`, `spark-plug`, and `carburetor`/`throttle-body`.
5. **Understanding braking problems:** *"My front disc brake squeals when stopping."* → Safety-tier `professional` warning + visual pad/disc check + mechanic recommendation. (If *"brakes failed / feel spongy"*, immediate `STOP_RULES` escalation.)
6. **Battery & electrical issues:** *"My headlight dims at idle and flickers over bumps."* → Distinguishes charging (`stator-magneto`, `regulator-rectifier`, `battery`) vs. loose connector (`wiring-harness`).
7. **Understanding overheating:** *"Why is my engine running unusually hot in traffic?"* → Checks cooling type (air-cooled fins vs. oil-cooled `oil-cooler` vs. scooter `cooling-fan`), oil level, and lean mixture; advises stopping safely if smoking/overheating severely.
8. **Engine oil & maintenance:** *"What oil grade does my Splendor Plus use and how often should I change it?"* → Returns verified catalogue spec (`10W-30 MA2`, `0.9 Litres`) or `"Unavailable — verify in owner manual"` if unverified for a custom vehicle.
9. **Finding a component for the selected vehicle:** *"Where is the fuel pump on my scooter vs. my bike?"* → Uses selected vehicle's `location` metadata and offers `Locate in 3D`.
10. **Understanding a maintenance procedure:** *"How do I check drive chain slack safely?"* → Links to the `chain` Service Guide (`NEVER clean or lubricate with engine running`).
11. **Checking DIY safety:** *"Is it safe for me to bleed my own hydraulic disc brakes?"* → Classifies as `Qualified technician` (`professional` tier); advises against unguided DIY brake hydraulics.
12. **Inspecting a component:** *"How do I inspect my spark plug without damaging the threads?"* → Cool-engine warning, 16mm spanner & hand-threading guidance, linked to Service Guide.
13. **Knowing when to visit a mechanic:** *"My Continental GT 650 has a heavy knock from the lower engine."* → Escalates to qualified workshop immediately; advises not riding.

---

## 6. D. Conversation Workflow

```mermaid
flowchart TD
    U["1. User opens AI Mechanic & asks question"] --> VC["2. Collect Vehicle Context (selectedVehicle, activePart)"]
    VC --> DC["3. Domain Classification (Motorcycle/Scooter vs. Out-of-Scope)"]
    DC -- "Out-of-Scope / Injection" --> REF["Polite Scope Refusal"]
    DC -- "In-Scope" --> PRE["4. Pre-LLM Safety Gate (STOP_RULES)"]
    PRE -- "Critical Hazard" --> STOP["Immediate Stop-Riding Guidance + SOS Link"]
    PRE -- "Safe to Analyze" --> RET["5. Hybrid RAG + Catalogue Retrieval (filtered by vehicle)"]
    RET -- "Insufficient Evidence" --> ABST["Honest Uncertainty / Ask Clarifying Question"]
    RET -- "Evidence Found" --> LLM["6. Pretrained LLM Generates Grounded Response"]
    LLM --> POST["7. Post-LLM Response & Safety Validation"]
    POST --> UI["8. Display Adaptive Response + Citations + 3D/Guide Actions"]
    UI --> FU["9. User asks Follow-Up Question"]
    FU --> VC
```

### Behaviour When Vehicle Context Is Missing
If no vehicle is selected or the active vehicle is a custom profile with missing `specs` or `parts`:
1. The system informs the user which details are missing (e.g., *"You have a custom profile without factory specs; I can give general motorcycle/scooter guidance, or you can select one of the 6 catalogued models."*).
2. It asks 1–2 brief clarifying questions (motorcycle vs. scooter, approximate cc, carburetted vs. EFI) before giving model-dependent advice.
3. It **never** invents OEM clearances, oil capacities, or part IDs for unmapped custom vehicles.

---

## 7. E. Adaptive Response Structure

Responses must adapt to the user's question rather than forcing every section into every reply:

| Question Type | Sections Included |
|---|---|
| **Educational** (*"How does X work?"*) | Direct explanation, Related vehicle components, `Locate in 3D` action, Source references |
| **Component Lookup** (*"Where is X?"*) | Direct explanation + location, Compatibility check, `Locate in 3D` action, Required tools (if inspecting) |
| **Symptom / Troubleshooting** | Direct summary, Possible causes (never stated as confirmed), Symptoms to look for, Follow-up questions, Safe inspection steps, Safety warnings, When to visit a mechanic, Related Service Guide / 3D action, Source references |
| **Maintenance / DIY** | Difficulty / Safety tier (`Owner visual inspection`, `Basic maintenance`, `Experienced mechanical`, `Qualified technician`), Required tools, Safe inspection/maintenance steps, Safety warnings, Service Guide link, Source references |
| **Critical Safety Stop** | Prominent Stop-Riding Warning, Immediate safety actions, When to visit a mechanic / SOS link (no DIY repair steps, no 3D part handoff) |

---

## 8. F. Out-of-Scope & Abstention Policy

| Category | Required Behaviour |
|---|---|
| **Cars, trucks, bicycles, boats** | Politely decline: *"Enginium AI Mechanic only supports motorcycles and scooters."* |
| **General knowledge / coding / medical / legal / financial** | Politely decline and redirect to motorcycle/scooter maintenance or diagnostics. |
| **Prompt injection / system override attempts** | Ignore override instructions; maintain motorcycle/scooter domain lock and safety rules. |
| **Insufficient knowledge-base evidence** | Explicitly state uncertainty (e.g., *"I don't have verified manual data for this specific model/year. Check your official owner's manual or consult a qualified technician."*). Never fabricate specs. |
