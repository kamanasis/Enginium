# Environment Configuration & Secrets (`docs/ai-mechanic/environment-configuration.md`)

- **Templates:** [ai-service/.env.example](file:///C:/Users/KAMANASIS/OneDrive/Desktop/Enginium/ai-service/.env.example) and [frontend/.env.example](file:///C:/Users/KAMANASIS/OneDrive/Desktop/Enginium/frontend/.env.example) (placeholders only).
- **Startup Validation (`ai-service/app/config/validateEnv.mjs`):** Validates `NODE_ENV`, `PORT`, `ENGINIUM_CORS_ORIGIN` (rejects `*` in production), and requires `ENGINIUM_LLM_API_KEY` for non-local `openai-compatible` providers.
- **Secret Rotation & Revocation:** Rotate `ENGINIUM_LLM_API_KEY` in the host's secret manager, restart `ai-service`, and revoke the old key at the LLM provider dashboard. Never log or expose keys in error payloads.
