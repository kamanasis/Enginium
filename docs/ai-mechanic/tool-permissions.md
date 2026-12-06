# Enginium Phase 16 — Tool Permissions (`ai-service/app/tools/permissions.mjs`)

- **Strict Permission Registry (`TOOL_PERMISSIONS`):**
  - `read`: `get_selected_vehicle`, `search_vehicle_parts`, `get_part_details`, `get_maintenance_guidance`, `search_technical_knowledge`
  - `controlled_execution`: `run_symptom_triage`
  - `user_approved_ui_handoff`: `request_part_inspection`
  - `authorized_read`: `get_vehicle_service_history`
- **Hard Exclusions:** Unregistered tools throw `TOOL_PERMISSION_DENIED`. The agent has zero access to `localStorage`, filesystem writes, OS shell, Three.js scene objects, or backend secrets.
- **UI Action Whitelist (`ALLOWED_UI_ACTIONS`):** Only `OPEN_PART_INSPECTION`, `OPEN_PART_DETAILS`, `SHOW_DIAGNOSTIC_RESULT`, and `SHOW_MAINTENANCE_GUIDE` are accepted; validated on both backend and frontend (`validateFrontendUiAction`).
