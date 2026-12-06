# Rate Limiting & Cost Controls (`docs/ai-mechanic/rate-limiting-and-cost-controls.md`)

- **API Rate Limiting:** Sliding-window per-IP limit (`ENGINIUM_RATE_LIMIT_PER_MIN`, default `30 req/min`, returning HTTP `429`).
- **Payload & Token Caps:** Max request body `16 KB` (`413`), max question `600` chars, `maxInputTokens = 3200`, `maxOutputTokens = 700`, `maxHistoryTurns = 4`, `maxToolCalls = 4`, `timeoutMs = 15000`, `maxRetries = 1`.
- **Safety Preservation:** `STOP_RULES` and safety warnings are never truncated by token/length limits.
