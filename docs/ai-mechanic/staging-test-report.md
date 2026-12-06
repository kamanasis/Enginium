# Staging & Verification Report (`docs/ai-mechanic/staging-test-report.md`)

- **Local Staging Simulation (`ai-service` `npm test`):** `32/32` passed (`1697.85 ms`), including `Prod-1` (startup env validation) and `Prod-2` (security headers, `X-Request-Id`, `413` oversized payload rejection, `/v1/ai-mechanic/metrics`).
- **Central Evaluation (`evaluation/run_phase17_eval.mjs`):** Knowledge `PASS`, Retrieval `14/14`, Safety `19/19`, Domain/Injection `17/17`, Agent `6/6`, Reliability `7/7`.
- **Frontend (`npm run lint`, `verify_phase2..8`):** `0` lint errors, all Node/SSR checks pass.
- **Not Yet Executed:** Remote cloud staging deployment and live hosted LLM API end-to-end call (`REQUIRES USER APPROVAL` + API key).
