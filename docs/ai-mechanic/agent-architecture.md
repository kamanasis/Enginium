# Enginium Phase 16 — Agent Architecture (`ai-service/app/agent/orchestrator.mjs`)

- **Execution Pipeline (`runAgentTurn`):**
  `User Message` → `checkDomainAndInjection()` → `runPreSafetyCheck()` (`STOP_RULES`) → `get_selected_vehicle` → `classifyAgentIntent()` (8 intents) → Bounded Tool Execution (`maxToolCalls = 4`) → Phase 14 `retrieveEvidencePackage()` → `buildPromptMessages()` → `llmProvider.generateStructuredResponse()` → `validateStructuredResponse()` → `runPostSafetyCheck()` → Whitelisted `ui_action` → Final Agent Response.
- **8 Deterministic Intents:** `general_knowledge`, `vehicle_specific`, `symptom_diagnosis`, `part_exploration`, `maintenance_guidance`, `safety_critical`, `app_navigation`, `unsupported`.
- **Bounded Loop:** `maxToolCalls = 4` prevents infinite/recursive tool loops. Every tool call is logged in `tools_used` and validated against `TOOL_PERMISSIONS`.
