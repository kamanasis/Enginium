# Deployment Guide (`docs/ai-mechanic/deployment-guide.md`)

**Status:** DOCUMENTED (Local/CI verified; live production deploy `REQUIRES USER APPROVAL`).

1. **Build Frontend:** `cd frontend && npm ci && npm run lint && npm run build` → deploy `frontend/dist/` to static HTTPS host with `VITE_AI_SERVICE_URL` pointing to the backend URL.
2. **Validate & Index Knowledge:**
   - `node knowledge/scripts/validate_knowledge.mjs`
   - `cd ai-service && npm run build-index`
3. **Verify AI Service:** `cd ai-service && npm test` and `node ../evaluation/run_phase17_eval.mjs`.
4. **Configure Backend Env:** Populate `ai-service/.env` from `ai-service/.env.example` (never commit `.env`).
5. **Start Backend:** `NODE_ENV=production node app/api/server.mjs` (runs `validateRuntimeConfig()` before binding).
