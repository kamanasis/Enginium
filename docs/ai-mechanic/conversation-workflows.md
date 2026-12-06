# Enginium Phase 16 — Agent Conversation Workflows

- **Scenario A (No vehicle selected):** `get_selected_vehicle` returns `selected: false` → agent abstains (`NO_SELECTED_VEHICLE`) and asks which motorcycle/scooter is used.
- **Scenario B (Vehicle-specific):** Resolves vehicle → searches/reads part details → retrieves RAG evidence → returns grounded answer + citations + optional `OPEN_PART_DETAILS`.
- **Scenario C (Part exploration):** Resolves vehicle → searches part → `request_part_inspection` → returns `OPEN_PART_INSPECTION` (`PartInspectionRequest` handoff to `LearnView` 3D viewer).
- **Scenario D (Troubleshooting):** Resolves vehicle → `run_symptom_triage` (`diagnosis.js`) + RAG → returns ranked possible causes + `SHOW_DIAGNOSTIC_RESULT`.
- **Scenario E (Maintenance):** Resolves vehicle → `get_maintenance_guidance` + RAG → returns tools, safety precautions, steps, and `SHOW_MAINTENANCE_GUIDE`.
- **Scenario F (Unsupported custom vehicle):** Detects `is_custom && part_count === 0` on exact-spec queries → abstains without inventing OEM tolerances.
- **Scenario G (Unrelated / Prompt injection):** Immediate `DOMAIN_REFUSAL_MESSAGE` (`status: "refused"`).
