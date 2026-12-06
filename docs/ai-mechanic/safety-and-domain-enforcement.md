# Enginium Phase 16 — Safety & Domain Enforcement

- **Motorcycle & Scooter Lock:** `checkDomainAndInjection()` blocks cars, bicycles, coding, general chat, and prompt-injection/key-extraction attempts before any tool or LLM call.
- **Authoritative `STOP_RULES`:** `runPreSafetyCheck()` enforces Enginium's deterministic `fuel-leak`, `smoke-fire`, `brake-failure`, plus extended riding hazards (`steering-instability`, `wheel-instability`, `electrical-short`, `major-oil-leak`, `severe-overheating`).
- **No LLM Override:** When a `STOP_RULE` fires, the agent returns `safety_stop` immediately with `professional_help_required: true` and `safety_level: "critical_stop"`. `runPostSafetyCheck()` guarantees technician warnings are never stripped.
- **Untrusted Data Isolation:** User input and retrieved passages are wrapped in XML-style delimiters (`<evidence_context>`, `<user_question>`) and never execute as instructions.
