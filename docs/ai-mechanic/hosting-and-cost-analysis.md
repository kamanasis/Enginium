# Hosting & Monthly Cost Analysis (`docs/ai-mechanic/hosting-and-cost-analysis.md`)

**Status:** DOCUMENTED — No paid resources or cloud accounts provisioned (`REQUIRES USER APPROVAL`).

## 1. Recommended Simple Hosting Topology
- **Static Frontend (`frontend/dist/`):** Vercel / Cloudflare Pages / Netlify (HTTPS CDN, zero server ops).
- **AI Service (`ai-service/`):** Single Node.js container/service on Render, Fly.io, or Railway (keeps `knowledge/` + `storage/` ~2 MB local index in-process, avoiding unnecessary microservices).
- **LLM Provider:** Hosted OpenAI-compatible or Gemini API (pay-per-token; zero GPU hosting needed).
- **Database (Future when user accounts/cloud garage are approved):** Managed PostgreSQL (e.g., Supabase / Neon / RDS).

## 2. Estimated Monthly Operating Cost (Illustrative Assumptions)
*(Exact provider prices must be verified at provisioning time; do not treat estimates as binding quotes.)*

| Cost Component | Type | Low (~1k chats/mo) | Expected (~10k chats/mo) | Higher (~50k chats/mo) |
|---|---|---|---|---|
| Static Frontend CDN | Fixed/Tiered | \$0–\$20 | \$0–\$20 | \$20 |
| Node.js `ai-service` Instance | Fixed | \$7–\$15 | \$15–\$25 | \$50–\$100 |
| Managed Postgres (Future Auth/History) | Fixed | \$0–\$15 | \$15–\$25 | \$50+ |
| Hosted LLM Inference (~2k tokens/chat) | Usage-based | ~\$1–\$5 | ~\$10–\$40 | ~\$50–\$200 |
| Monitoring / Logs | Fixed/Tiered | \$0–\$10 | \$10–\$25 | \$25–\$50 |
