# Incident Response Plan (`docs/ai-mechanic/incident-response-plan.md`)

| Incident | Severity | Detection | Containment & Recovery |
|---|---|---|---|
| **Safety-Critical AI Regression** | **P0** | Safety test failure / user report | Disable AI Agent endpoint or set `VITE_AI_SERVICE_URL` off; `DiagnoseView` falls back automatically to deterministic `STOP_RULES` & `diagnosis.js`. Never disable `STOP_RULES`. |
| **Secret Exposure** | **P0** | Secret scan / log alert | Revoke exposed key immediately at provider, rotate `ENGINIUM_LLM_API_KEY`, redeploy backend, audit logs. |
| **LLM Provider Outage / 429 Spike** | **P1** | `errors_total` / `503` spike | Bounded retries protect server; users fall back cleanly to offline `DiagnoseView` triage. |
| **Knowledge / Index Corruption** | **P1** | `validate-knowledge` failure | Restore last known-good `knowledge/` commit and run `npm run build-index`. |
| **Abnormal Provider Cost** | **P2** | Token telemetry spike | Lower `ENGINIUM_RATE_LIMIT_PER_MIN` and `maxOutputTokens` or switch provider quota cap. |
