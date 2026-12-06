# Phase 18 — Model Versioning & Rollback

Because Phase 18 resulted in a **NO-GO** decision, no customized/fine-tuned model checkpoints were produced.

- **Active Baseline Configuration (`ai-service/app/config/settings.mjs`):**
  - `ENGINIUM_LLM_PROVIDER` (default: `offline-grounded-test-provider`; live adapter: `openai-compatible`)
  - `ENGINIUM_LLM_MODEL` (default: `deterministic-evidence-synthesizer-v1`)
  - `Prompt-Version: 1.0.0` (`ai-service/app/prompts/system_prompt.md`, tracked in `metadata.prompt_version`)
- **Rollback:** Switching back to any baseline model or prompt version requires only updating `ENGINIUM_LLM_PROVIDER` / `ENGINIUM_LLM_MODEL` environment variables on the backend without modifying `frontend/` or `orchestrator.mjs`.
