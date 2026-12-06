# Enginium AI Mechanic — AI Agent Capabilities & Tool Integration

**Status:** Proposed Tool Contracts (Phase 12 Specification)  
**Target Implementation:** Future Phase 16 (`ai-service/app/tools/` + controlled React bridge in `frontend/`).

> **Important:** The tool names below (`get_selected_vehicle`, `search_vehicle_parts`, etc.) are **proposed interfaces** for Phase 16. They do not exist as AI-callable tools today.

---

## 1. Strict Control & Safety Rules

1. **No direct `localStorage` access:** The LLM must never read or write `localStorage` keys (`enginium_service_history`, `enginium_custom_vehicles`, etc.).
2. **No direct vehicle record mutation:** The LLM cannot create, edit, or delete vehicles or service logs.
3. **No safety bypass:** The LLM cannot disable or override `STOP_RULES` or `classifySafetyTier()` in `frontend/src/data/diagnosis.js`.
4. **No invented part IDs:** Every `partId` passed to 3D inspection or Service Guide links must be validated against the selected vehicle's `parts` array.
5. **No direct Three.js scene manipulation:** The LLM never touches `scene`, `camera`, or `bikeScene.js`.
6. **Controlled application interfaces only:** All UI actions pass through validated schemas on the application bridge.
7. **Reuse `PartInspectionRequest`:** 3D inspection handoff reuses Enginium's existing `PartInspectionRequest` contract (`frontend/src/data/diagnosis.js`, lines 16–23) and `handleInspectPart` (`frontend/src/App.jsx`).

---

## 2. Tool Interaction Flow

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Enginium Frontend Bridge
    participant BE as AI Service Orchestrator
    participant T as Validated Tool Layer

    U->>FE: Asks question or clicks AI action
    FE->>BE: Sends query + VehicleContext
    BE->>T: Calls get_part_details / run_symptom_triage / get_safety_guidance
    T-->>BE: Returns validated catalogue/triage JSON
    BE-->>FE: Returns answer + optional PartInspectionRequest action
    FE->>FE: Validates partId in selectedVehicle.parts
    FE->>U: Renders answer + "Locate in 3D" / "Open Service Guide" button
```

---

## 3. Proposed Tool Specifications

### 1. `get_selected_vehicle`
- **Purpose:** Retrieve read-only context of the currently active motorcycle or scooter.
- **Input Schema:** `{}` (no parameters; derived from authenticated/session `VehicleContext`).
- **Output Schema:**
  ```json
  {
    "vehicleId": "string",
    "name": "string",
    "make": "string",
    "model": "string",
    "type": "Motorcycle | Scooter",
    "engine": "string | null",
    "specs": { "oilType": "string?", "oilCapacity": "string?", "sparkPlugGap": "string?" },
    "partCount": 41,
    "isCustom": false
  }
  ```
- **Validation & Error Handling:** If `selectedVehicle` is missing or malformed, return `{ error: "NO_ACTIVE_VEHICLE", fallback: "Ask user to select a vehicle" }`.
- **Existing Reuse:** Reads `selectedVehicle` state from `App.jsx` (read-only). Needs a thin serialized context selector; no `localStorage` access.

### 2. `search_vehicle_parts`
- **Purpose:** Search components inside the selected vehicle's catalogue by keyword, symptom, or standard category.
- **Input Schema:**
  ```json
  {
    "vehicleId": "string (required)",
    "query": "string (required, max 100 chars)",
    "category": "string (optional, must match STANDARD_CATEGORIES)"
  }
  ```
- **Output Schema:**
  ```json
  {
    "vehicleId": "string",
    "matches": [
      { "partId": "string", "name": "string", "category": "string", "subcategory": "string", "is3dSelectable": true }
    ]
  }
  ```
- **Validation & Error Handling:** Reject unknown `vehicleId` or invalid `category`; cap `matches` at 10 items. Return `[]` if none match (never invent IDs).
- **Existing Reuse:** Mirrors the search/category filtering logic in `LearnView.jsx` over `vehicles.js` + `catalogueSchema.js`; requires a pure shared helper function for backend/frontend reuse.

### 3. `get_part_details`
- **Purpose:** Retrieve full normalized specification, location, tools, and safety warnings for one component.
- **Input Schema:** `{ "vehicleId": "string (required)", "partId": "string (required)" }`
- **Output Schema:**
  ```json
  {
    "partId": "string",
    "name": "string",
    "category": "string",
    "location": "string",
    "purpose": "string",
    "specifications": { "key": "string" },
    "maintenanceLevel": "string",
    "serviceInterval": "string",
    "safetyWarnings": "string",
    "manufacturerReference": "string",
    "is3dSelectable": true
  }
  ```
- **Validation & Error Handling:** Verify `partId` exists in `vehicle.parts`. If missing, return `{ error: "PART_NOT_ON_VEHICLE" }`.
- **Existing Reuse:** Reuses `enrichVehicleCatalogue()` fields from `catalogueSchema.js` and `getBlueprintSupportInfo()` from `bikeParts.js`.

### 4. `run_symptom_triage`
- **Purpose:** Connect conversational troubleshooting to Enginium's existing deterministic symptom classifier and ranking engine.
- **Input Schema:**
  ```json
  {
    "vehicleId": "string (required)",
    "symptomText": "string (required, max 300 chars)",
    "answers": { "questionId": "boolean | null" }
  }
  ```
- **Output Schema:**
  - If `STOP_RULES` matches: `{ "type": "stop", "stop": { "id": "string", "title": "string", "message": "string" } }`
  - If family matches: `{ "type": "diagnosis", "familyLabel": "string", "questions": [...], "diagnosis": { "possibleIssue": "string", "confidenceList": [...], "safetyClassification": {...}, "inspectionRequest": {...} } }`
  - If unknown: `{ "type": "unknown" }`
- **Validation & Error Handling:** If `vehicle.parts` is empty (e.g., unmapped custom vehicle), return `{ "type": "insufficient_vehicle_parts" }`.
- **Existing Reuse:** **Directly reuses** `classifySymptom()`, `buildDiagnosis()`, and `buildStopResult()` in `frontend/src/data/diagnosis.js`. Needs only a pure wrapper API in Phase 16.

### 5. `get_service_guide`
- **Purpose:** Retrieve inspection steps, DIY steps, required tools, and safety tier for a component's Service Guide.
- **Input Schema:** `{ "vehicleId": "string (required)", "partId": "string (required)" }`
- **Output Schema:**
  ```json
  {
    "partId": "string",
    "partName": "string",
    "safetyTier": "beginner | intermediate | professional",
    "professionalRecommended": false,
    "requiredTools": ["string"],
    "inspectionSteps": ["string"],
    "diySteps": ["string"],
    "safetyWarnings": "string"
  }
  ```
- **Validation & Error Handling:** Validate `partId` exists on `vehicleId`; if `professionalRecommended` is `true`, ensure `diySteps` are never presented without technician escalation.
- **Existing Reuse:** Reuses `classifySafetyTier()` (`diagnosis.js`) and `inspectionSteps` / `diySteps` / `requiredTools` (`catalogueSchema.js`). Read-only; does not read/write `enginium_guide_progress` in `localStorage`.

### 6. `inspect_part_in_3d`
- **Purpose:** Request the Enginium UI to open `LearnView` and focus the 3D viewer on a specific component.
- **Input Schema:**
  ```json
  {
    "vehicleId": "string (required)",
    "targetPartId": "string (required)",
    "reason": "string (optional)",
    "relatedPartIds": ["string"]
  }
  ```
- **Output Schema:** `{ "accepted": true, "inspectionRequest": "PartInspectionRequest", "meshSupport": "direct | proxy | none" }`
- **Validation & Error Handling:** Frontend bridge checks `vehicle.id === selectedVehicle.id` and `targetPartId` exists in `selectedVehicle.parts`, plus `resolveBlueprintPartId(targetPartId)` in `bikeParts.js`. Rejects fabricated IDs cleanly.
- **Existing Reuse:** **Directly reuses** the existing `PartInspectionRequest` contract (`diagnosis.js`) and `handleInspectPart` (`App.jsx` → `LearnView.jsx`).

### 7. `get_safety_guidance`
- **Purpose:** Retrieve deterministic safety escalation rules and emergency guidance for a symptom or component.
- **Input Schema:** `{ "symptomText": "string", "partId": "string (optional)" }`
- **Output Schema:**
  ```json
  {
    "isStopCondition": false,
    "stopRule": "object | null",
    "safetyTier": "beginner | intermediate | professional",
    "guidance": "string",
    "showEmergencySosOption": false
  }
  ```
- **Validation & Error Handling:** Always runs deterministic `STOP_RULES` first; LLM cannot suppress `isStopCondition: true`.
- **Existing Reuse:** Reuses `STOP_RULES`, `classifySymptom()`, and `classifySafetyTier()` from `diagnosis.js`, plus triggers the existing `emergencyMode` SOS modal option in `App.jsx`.
