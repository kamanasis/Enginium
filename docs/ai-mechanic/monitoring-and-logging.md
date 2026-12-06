# Monitoring & Logging (`docs/ai-mechanic/monitoring-and-logging.md`)

Implemented in `ai-service/app/monitoring/telemetry.mjs` and exposed at `GET /v1/ai-mechanic/metrics`:
- **Health & Performance:** `requests_total`, `errors_total`, `rate_limited_total`, `p50_latency_ms`, `p95_latency_ms`, `uptime_seconds`.
- **AI Quality & Safety Signals:** `safety_stops_total`, `domain_refusals_total`, `abstentions_total`, `tool_calls_total`, `prompt_tokens_total`, `completion_tokens_total`.
- **Privacy-Conscious Logs:** JSON logs emit `ts`, `request_id`, `route`, `status_code`, `outcome`, `intent`, and `latency_ms` — **never** user questions, PII, or API keys.
