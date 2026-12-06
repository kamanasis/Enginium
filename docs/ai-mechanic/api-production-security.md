# API Production Security (`docs/ai-mechanic/api-production-security.md`)

Implemented and tested in `ai-service/app/api/server.mjs`:
- **Routes:** `GET /health`, `GET /v1/ai-mechanic/metrics`, `POST /v1/ai-mechanic/chat`, `POST /v1/ai-mechanic/agent`.
- **Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Request-Id`.
- **Input & Payload Guards:** `16 KB` max request body (`413`), `1–600` char `question` validation (`400`), `vehicleContext` object check (`400`), `sessionId` regex sanitization, `20s` request timeout (`504`).
- **CORS Allowlist:** Strict origin matching via `ENGINIUM_CORS_ORIGIN`.
- **Safe Errors:** Zero stack traces, internal prompts, or secrets returned to clients.
