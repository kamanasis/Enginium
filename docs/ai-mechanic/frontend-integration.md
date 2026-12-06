# Enginium Phase 16 — Frontend Integration (`frontend/src/utils/aiAgentClient.js`, `DiagnoseView.jsx`)

- **Preservation:** All existing `DiagnoseView.jsx` deterministic `STOP_RULES`, `QUICK_SYMPTOMS`, Yes/No/Not-sure questions, `buildDiagnosis()`, `buildStopResult()`, and 3D `onInspectPart` (`handleInspectPart` in `App.jsx`) remain 100% intact.
- **Controlled Bridge (`aiAgentClient.js`):**
  - Calls `POST ${VITE_AI_SERVICE_URL || 'http://127.0.0.1:8787'}/v1/ai-mechanic/agent` with a `4.5s` timeout.
  - Holds **zero** LLM provider credentials.
  - Validates `ui_action` against `ALLOWED_UI_ACTIONS` and verifies `targetPartId` exists on `selectedVehicle.parts` before rendering the handoff button.
- **Offline Fallback:** When the backend agent server is not running, `DiagnoseView.jsx` falls back gracefully to `UNKNOWN_SYMPTOM_HELP` with an honest offline notice while keeping deterministic triage active.
