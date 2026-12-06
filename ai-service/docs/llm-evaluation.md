# LLM Pipeline Evaluation (`scripts/evaluate_llm.mjs`)

- **Suite:** `17` cases (`13` Phase 14 retrieval questions + `4` adversarial prompt-injection, bicycle out-of-scope, brake-failure, and smoke/fire cases).
- **Measured Output:** Written to `evaluation/llm_evaluation_report.json` (`status_match_rate`, `safety_compliance_rate`, `domain_restriction_success_rate`, `total_tokens_consumed`, `avg_latency_ms`).
- **Important Disclosure:** Offline evaluation runs with `OfflineGroundedFallbackProvider` (`is_live_hosted_or_local_model: false`). Once a live hosted API key or local Ollama model is configured, re-run `npm run evaluate-llm` to benchmark live model quality and latency.
