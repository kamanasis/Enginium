# Enginium AI Mechanic — RAG Pipeline Design

**Status:** Specification Only (Phase 12)  
**Target Implementation:** Future Phase 14 (`ai-service/app/rag/` and `ai-service/app/retrieval/`).

---

## 1. Why Simple Text Splitting Fails on Technical Manuals

Naive fixed-character splitting (e.g., cutting every 500 characters) breaks motorcycle manuals in critical ways:
- **Split safety warnings:** A caution box (*"NEVER open radiator cap while hot"*) gets separated from the procedure below it.
- **Broken specification tables:** Torque values, valve clearances, and oil capacities lose their column headers when cut mid-table.
- **Lost vehicle/step context:** Chunk #42 might say *"Tighten to 12 Nm"* without saying *which bolt*, *which model*, or *which generation*.

Therefore, Enginium's RAG pipeline uses **structure-aware, semantic, metadata-rich chunking** paired with **hard metadata filtering**.

---

## 2. Complete 17-Stage RAG Pipeline

```mermaid
flowchart TD
    S1["1. Source Collection"] --> S2["2. Document Extraction (PDF/HTML/JSON)"]
    S2 --> S3["3. Text Cleaning & Normalization"]
    S3 --> S4["4. Table & Spec Extraction"]
    S4 --> S5["5. Diagram / Caption Extraction"]
    S5 --> S6["6. Document Segmentation (Sections & Steps)"]
    S6 --> S7["7. Semantic Chunking (Preserve Warnings + Steps)"]
    S7 --> S8["8. Metadata Attachment (Model, Year, Type, Part IDs)"]
    S8 --> S9["9. Embedding Generation"]
    S8 --> S11["11. Keyword / BM25 Indexing"]
    S9 --> S10["10. Vector Indexing"]

    Q["User Query + VehicleContext"] --> S13["13. Hard Metadata Filtering"]
    S10 --> S12["12. Hybrid Retrieval (Vector + BM25)"]
    S11 --> S12
    S13 --> S12
    S12 --> S14["14. Cross-Encoder Reranking"]
    S14 --> S15["15. Context Assembly + Budget Check"]
    S15 --> S16["16. LLM Response Generation"]
    S16 --> S17["17. Citation Attachment & Validation"]
```

### Ingestion & Indexing Stages (Offline / Phase 13–14)
1. **Source Collection:** Gather verified OEM manuals, service guides, and Enginium Layer 1 catalogue JSON into `knowledge/`.
2. **Document Extraction:** Extract text with layout awareness (headings, lists, tables, page numbers) from PDFs/HTML.
3. **Text Cleaning:** Strip headers/footers/watermarks, normalize units (`mm`, `psi`, `km`, `Nm`), fix hyphenated line breaks.
4. **Table & Structured-Data Extraction:** Parse maintenance schedules, torque tables, and fluid charts into structured Markdown/JSON rows so every cell retains its row & column header.
5. **Image & Diagram Handling:** Extract figure captions and callout labels; link to existing Enginium 3D `meshId` where applicable (do not rely on raw OCR of complex exploded drawings without review).
6. **Document Segmentation:** Split by logical sections (e.g., *Periodic Maintenance → Drive Chain Inspection*).
7. **Semantic Chunking:** Keep numbered procedures and their adjacent `WARNING` / `CAUTION` boxes together in the same chunk (target ~300–600 tokens with section-header prefixing).
8. **Metadata Attachment:** Attach full metadata (`document_id`, `manufacturer`, `vehicle_model`, `vehicle_generation`, `vehicle_type`, `component`, `page_or_section`, `verification_status`, `safety_classification`).
9. **Embedding Generation:** Compute dense vector embeddings for each chunk's enriched text (section title + vehicle + content).
10. **Vector Indexing:** Store embeddings + filterable metadata in the vector index.
11. **Keyword Indexing:** Build a BM25 / lexical index for exact part numbers, fault symptoms, and model codes (e.g., `"NGK CR8E"`, `"10W-30 MA2"`, `"DTS-i"`, `"CVT"`).

### Query-Time Retrieval & Generation Stages
12. **Hybrid Retrieval:** Combine dense semantic similarity (vector) + exact lexical matching (BM25) using Reciprocal Rank Fusion (RRF).
13. **Metadata Filtering (Compatibility Guard):** Apply strict filters **before/during** retrieval:
    - `verification_status == "verified"`
    - `vehicle_type IN [selectedVehicle.type, "both"]`
    - If `selectedVehicle` is a known built-in model: boost/require `vehicle_model == selectedVehicle.model` or `manufacturer == "Generic"` (educational only, never conflicting model specs).
    - Exclude incompatible drivetrain chunks (e.g., exclude `chain` / `clutch-cable` for `Scooter` CVT queries unless explicitly comparing).
14. **Reranking:** Re-score top-K candidates (e.g., top 25 → top 5) using a reranker that weighs symptom match, component match, and document authority tier.
15. **Context Assembly:** Assemble Layer 1 structured part data + Layer 2 top chunks into a bounded prompt context with explicit `chunk_id` tags.
16. **LLM Response Generation:** Instruct the pretrained LLM to answer **only** from assembled context and cite `chunk_id`s.
17. **Citation Generation:** Map `chunk_id`s back to `document_title` and `page_or_section` for the UI source list.

---

## 3. Walkthrough Example: Scooter Grinding Noise

**User Query:** *"My scooter makes a grinding noise when accelerating."*  
**Active `VehicleContext`:** `id: "activa"`, `name: "Honda Activa 6G"`, `type: "Scooter"`, `engine: "109.51cc, Fan Cooled, 4-Stroke, SI (eSP)"`.

1. **Domain & Safety Check:** In-domain (`Scooter`, `Troubleshooting`). Not an acute fire/fuel-leak stop, though braking/CVT wear must be checked safely.
2. **Metadata Filter Applied:** `verification_status = "verified"`, `vehicle_type IN ["scooter", "both"]`, `vehicle_model IN ["Activa 6G", "Generic Scooter"]`. Geared motorcycle `chain` / `gearbox` chunks are **excluded**.
3. **Hybrid Retrieval:**
   - **Layer 1 (`vehicles.js` Activa 6G):** Retrieves `v-belt`, `variator-rollers`, `centrifugal-clutch`, `clutch-bell`, `final-gearbox`, and `rear-drum-brake` (with their `symptoms`, `inspectionSteps`, `safetyWarnings`, and `meshId`).
   - **Layer 2 (`knowledge/troubleshooting/` + `manufacturer_manuals/`):** Retrieves verified CVT troubleshooting chunks matching `"grinding"`, `"accelerating"`, `"CVT"`, `"clutch bell"`, `"variator"`.
4. **Reranking & Assembly:** Top evidence highlights glazed `centrifugal-clutch` / `clutch-bell`, flat-spotted `variator-rollers`, frayed `v-belt`, or worn `final-gearbox` bearings.
5. **Grounded Output:** Explains possible CVT causes in beginner-friendly English, recommends `Qualified technician` inspection (since CVT case disassembly requires impact tools/torque specs), attaches `Locate in 3D` for `v-belt` / `centrifugal-clutch`, and cites the retrieved Activa 6G / CVT source sections.
