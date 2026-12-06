# Rollback Procedure (`docs/ai-mechanic/rollback-procedure.md`)

1. **Frontend Rollback:** Re-promote previous static build artifact on static CDN (or disable AI endpoint call by unsetting `VITE_AI_SERVICE_URL` — `DiagnoseView` remains 100% functional offline).
2. **Backend Rollback:** Redeploy previous container/commit tag and restart `node app/api/server.mjs`.
3. **Knowledge / Index Rollback:** `git checkout <last-good-commit> -- knowledge/` followed by `cd ai-service && npm run build-index` and service restart.
4. **Model / Prompt Rollback:** Update `ENGINIUM_LLM_PROVIDER` / `ENGINIUM_LLM_MODEL` env vars and restart backend.
