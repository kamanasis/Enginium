# Safety Integration (`app/safety/validator.mjs`)

1. **Preserves Frontend `STOP_RULES`:** Mirrors `fuel-leak`, `smoke-fire`, and `brake-failure` from `frontend/src/data/diagnosis.js`, plus extended hazards (`steering-instability`, `wheel-instability`, `electrical-short`, `major-oil-leak`, `severe-overheating`).
2. **Pre-LLM Gate (`runPreSafetyCheck`):** Immediately returns a `safety_stop` response advising the user not to ride and to seek qualified assistance. The LLM is never given a chance to downgrade it.
3. **Post-LLM Gate (`runPostSafetyCheck`):** Forces `professional_help_required: true` and prepends a technician/safety warning whenever retrieved evidence has `critical_stop` or `professional` safety classification.
