# Enginium Phase 16 — Agent Evaluation (`ai-service/scripts/evaluate_agent.mjs`)

- **Automated Test Suite (`ai-service/tests/test_agent_and_tools.test.mjs`):** Covers tool permissions, missing vehicle, compatibility mismatch, missing 3D mapping, `diagnosis.js` reuse, service history authorization, Scenarios A–G, `STOP_RULES`, tool-call limit, and `POST /v1/ai-mechanic/agent`.
- **E2E Benchmark (`ai-service/evaluation/agent_evaluation_report.json`):** `9` E2E scenarios measuring `intent_routing_accuracy`, `status_accuracy`, `ui_handoff_success_rate`, and `avg_latency_ms`.
- **Limitation:** Evaluated using `OfflineGroundedFallbackProvider` (`deterministic-evidence-synthesizer-v1`); live hosted/Ollama latency and phrasing quality should be re-measured once an API key or local Ollama daemon is configured.
