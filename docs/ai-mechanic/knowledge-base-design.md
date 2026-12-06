# Enginium AI Mechanic — Knowledge Base Architecture

**Status:** Specification Only (Phase 12)  
**Target Directory (Future Phase 13):** `knowledge/` (`vehicle_catalogues/`, `manufacturer_manuals/`, `component_knowledge/`, `troubleshooting/`, `maintenance/`, `safety/`, `source_metadata/`).

---

## 1. Two-Layer Knowledge Design

To combine exact vehicle-specific facts with rich diagnostic and repair prose, the knowledge base is split into two complementary layers:

```mermaid
flowchart TB
    subgraph L1["Layer 1: Structured Vehicle Knowledge (Existing Enginium Catalogue)"]
        V["vehicles.js (6 Models)"]
        CS["catalogueSchema.js (11 Standard Categories)"]
        BP["bikeParts.js (3D Mesh & Placement Levels)"]
        V --> CS
        BP --> CS
    end

    subgraph L2["Layer 2: Document-Based Technical Knowledge (Future Phase 13)"]
        MAN["Manufacturer Owner & Service Manuals"]
        TRB["Troubleshooting & Symptom Guides"]
        MNT["Maintenance & Inspection Procedures"]
        SAF["Safety & Hazard Bulletins"]
    end

    L1 --> RET["Hybrid Retrieval & Compatibility Engine"]
    L2 --> RET
```

---

## 2. Layer 1: Structured Vehicle Knowledge (Reusing Existing Catalogue)

Enginium already ships a normalized structured catalogue in `frontend/src/data/vehicles.js` enriched at runtime by `enrichVehicleCatalogue()` in `frontend/src/data/catalogueSchema.js`. **Layer 1 reuses this directly without duplicating vehicle definitions.**

### Existing Fields Reused for AI Grounding
| Existing Field | Source | AI Mechanic Usage |
|---|---|---|
| `id`, `make`, `model`, `name`, `type`, `engine`, `power` | `vehicles.js` | Exact vehicle identity & platform filtering |
| `specs` (`oilType`, `oilCapacity`, `sparkPlugGap`, `tirePressureFront`, `tirePressureRear`) | `vehicles.js` | Deterministic spec answers (never guessed) |
| `parts[].id`, `name`, `category`, `subcategory`, `system` | `catalogueSchema.js` | Canonical component taxonomy across 11 `STANDARD_CATEGORIES` |
| `parts[].purpose`, `description`, `location` | `catalogueSchema.js` | Beginner-friendly component explanations & physical location |
| `parts[].vehicleCompatibility`, `relatedParts` | `catalogueSchema.js` | Cross-component reasoning & compatibility filtering |
| `parts[].inspectionSteps`, `diySteps`, `requiredTools` | `catalogueSchema.js` | Grounded inspection checklists & tool lists |
| `parts[].serviceInterval`, `maintenanceLevel`, `safetyWarnings` | `catalogueSchema.js` | Safety-tier classification & maintenance guidance |
| `parts[].meshId`, `meshSupport`, `is3dSelectable` | `bikeParts.js` | Validating whether a part can trigger `Locate in 3D` |
| `parts[].manufacturerReference` | `catalogueSchema.js` | Explicit provenance / unverified-tolerance disclaimers |

### Exporting Layer 1 for Backend Use (Future Phase 13)
In Phase 13, a build/sync script will export the normalized output of `enrichVehicleCatalogue()` into `knowledge/vehicle_catalogues/` as versioned JSON so the backend RAG engine and the frontend share one single source of truth.

---

## 3. Layer 2: Document-Based Technical Knowledge

Layer 2 stores verified prose, tables, wiring/system explanations, and torque/clearance charts extracted from technical documents.

### Required Document Metadata Schema
Every ingested document and every derived chunk **must** carry the following metadata fields:

| Field | Type | Example | Purpose |
|---|---|---|---|
| `document_id` | string | `hero-splendor-plus-fi-om-2021` | Unique immutable identifier |
| `document_title` | string | `Hero Splendor+ FI Owner's Manual (Dec 2021)` | Human-readable citation title |
| `manufacturer` | string | `Hero MotoCorp` / `Honda` / `Royal Enfield` / `Bajaj` / `Generic` | Brand-level filtering |
| `vehicle_model` | string | `Splendor Plus` / `Activa 6G` / `Continental GT 650` | Model-level filtering |
| `vehicle_generation` | string | `BS6 FI` / `J-Series` / `650 Parallel-Twin` | Prevents mixing carburetted vs. EFI or older generations |
| `applicable_model_years` | array/range | `[2020, 2021, 2022, 2023]` | Year-range compatibility |
| `vehicle_type` | enum | `motorcycle` \| `scooter` \| `both` | Hard separation (e.g., CVT scooter vs. geared motorcycle) |
| `system` | string | `Powertrain & Valvetrain` / `CVT Transmission` | Maps to `SYSTEM_BY_CATEGORY` |
| `component` | string[] | `["spark-plug", "ignition-coil"]` | Maps to canonical `vehicles.js` part IDs |
| `document_type` | enum | `owner_manual` \| `service_manual` \| `troubleshooting_guide` \| `maintenance_guide` \| `safety_bulletin` \| `educational` | Source authority ranking |
| `page_or_section` | string | `pp. 42-43 / Periodic Maintenance` | Exact citation anchor |
| `revision_date` | ISO date | `2021-12-01` | Freshness & supersession tracking |
| `source_reference` | string | URL, ISBN, or publisher reference | Auditability |
| `verification_status` | enum | `verified` \| `pending_review` \| `deprecated` | Only `verified` docs are served to users |
| `safety_classification` | enum | `beginner` \| `intermediate` \| `professional` \| `critical_stop` | Drives safety warnings & technician escalation |

---

## 4. Handling Conflicting, Outdated, or Unverified Sources

Never assume a document is accurate simply because it exists.

1. **Source Authority Hierarchy:**
   - **Tier 1 (Highest):** Official Manufacturer Service Manual / Owner's Manual matching exact `manufacturer + vehicle_model + vehicle_generation + applicable_model_years`.
   - **Tier 2:** Verified aftermarket workshop manual (e.g., Haynes/Clymer) for the exact model.
   - **Tier 3:** Enginium curated educational / safety documentation (`vehicle_type: "both"`, no model-specific tolerances).
   - **Rejected:** Unverified forum posts, blog speculation, or car/bicycle sources.
2. **Conflict Resolution Policy:**
   - If Tier 1 conflicts with Tier 2 or Tier 3, **Tier 1 wins** and the conflicting chunk is flagged for review.
   - If two Tier 1 manuals differ by model year/generation (e.g., BS4 Carburettor vs. BS6 FI Splendor+), **do not average or guess** — return the generation-specific value or ask the user which model year/fuel system they own.
3. **Deprecation & Quarantine:**
   - Outdated revisions are marked `verification_status: "deprecated"` and excluded from retrieval while keeping audit history in `knowledge/source_metadata/`.
   - Any document with `verification_status: "pending_review"` is blocked from production retrieval.
