# Enginium Phase 16 — Controlled Tool Registry (`ai-service/app/tools/registry.mjs`)

| Tool | Underlying Reuse | Rules Enforced |
|---|---|---|
| `get_selected_vehicle` | `vehicleContext` + `knowledge/vehicle_catalogues/` | Never invents a default vehicle |
| `search_vehicle_parts` | `knowledge/vehicle_catalogues/` | Returns parts only for selected vehicle |
| `get_part_details` | `knowledge/vehicle_catalogues/` | Preserves `Unavailable` labels; never invents specs |
| `run_symptom_triage` | Reuses `frontend/src/data/diagnosis.js` (`classifySymptom`, `buildDiagnosis`, `buildStopResult`) | No competing engine; preserves `MATCH_CAP = 0.9` & `STOP_RULES` |
| `get_maintenance_guidance` | `knowledge/maintenance/` | Marks unverified intervals unavailable |
| `search_technical_knowledge` | Phase 14 `retrieveEvidencePackage()` | Enforces vehicle compatibility & citations |
| `request_part_inspection` | `bikeParts.js` (`getBlueprintSupportInfo`) + `PartInspectionRequest` | Rejects `meshSupport === 'none'` (`NO_3D_MAPPING`); never mutates Three.js |
| `get_vehicle_service_history` | Authorized request-scoped `authorizedServiceHistory` slice | Never accesses `localStorage`; returns `available: false` if unauthorized |
