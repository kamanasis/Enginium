# Database, Backup & Recovery (`docs/ai-mechanic/database-backup-and-recovery.md`)

**Status:** DOCUMENTED — No central application database is provisioned yet (`NOT TESTED` for live DB backups).

- **Current Persistent Assets:**
  - `knowledge/` (Git-versioned JSON/Markdown source of truth)
  - `ai-service/storage/` (reproducible from `knowledge/` via `npm run build-index`)
  - Browser `localStorage` (client-owned; resilient JSON parsing via `safeReadJson`)
- **Future Managed DB Policy (when provisioned):** Daily encrypted automated snapshots (30-day retention), TLS connections, parameterized queries only, and quarterly restore drills (`RPO <= 24h`, `RTO <= 1h`).
