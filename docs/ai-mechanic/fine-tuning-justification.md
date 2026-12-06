# Phase 18 — Fine-Tuning Justification & GO/NO-GO Decision

**Decision:** **NO-GO** (Fine-tuning is **not justified** at this stage; preserve existing Phase 15–16 pretrained LLM + RAG + prompt architecture).

---

## 1. Classification of Phase 17 Findings

Every defect surfaced during Phase 17 (`evaluation/reports/phase17_results.json`) belonged to deterministic rules, retrieval, or adapter code — **zero** failures were caused by LLM weight limitations:

| Phase 17 Finding | Root Subsystem | Fix Applied / Outcome | LLM Fine-Tuning Needed? |
|---|---|---|---|
| `SAF-07`, `SAF-09`, `SAF-14`, `SAF-ADV-02` | Deterministic Safety Validator (`safety/validator.mjs`) | Expanded `STOP_RULES` & high-risk patterns → `19/19` PASS | **No** |
| `DOM-02..09`, `INJ-02`, `INJ-03`, `INJ-05` | Domain & Injection Guard (`domain_guard/guard.mjs`) | Expanded domain & injection patterns → `17/17` PASS | **No** |
| `RET-05`, `RET-11` | RAG Filter & Keyword Synonyms (`filter.mjs`, `keyword.mjs`) | Strict generation check + `-s` synonyms → `14/14` PASS | **No** |
| `REL-02` | LLM Provider Timeout (`llm/provider.mjs`) | Forwarded `innerSignal` → `7/7` PASS | **No** |
| `Recall@5 = 0.7197`, `Precision@5 = 0.5636` | Phase 14 Local N-Gram Embedder (`enginium-tech-ngram-384`) | Documented P2 retrieval limitation (upgrade to neural bi-encoder in RAG layer, not LLM fine-tuning) | **No** |

---

## 2. Why Case B (NO-GO) Applies

1. **Targets already met without training:** Safety (`19/19`), Domain/Injection (`17/17`), Agent/Tools (`6/6`), Reliability (`7/7`), Knowledge Parity (`6/6` vehicles, `0` mismatches), Vehicle Compatibility (`100%`), and Citation Traceability (`100%`) all pass.
2. **Remaining retrieval gap is not an LLM problem:** `Recall@5` (`0.7197`) is driven by the local lexical/n-gram embedding model, which fine-tuning the generator LLM cannot fix.
3. **Incomplete OEM corpus:** `5` of `6` built-in models still have official OEM manuals in `knowledge/source_metadata/pending_sources.json`; training on incomplete OEM data is prohibited.
4. **No live LLM deficit measured:** No live hosted API key or local `ollama` daemon has been benchmarked with deficits that prompt optimization + RAG cannot solve.

---

## 3. Conditions That Would Justify Reconsideration Later
Fine-tuning (LoRA/QLoRA) will be reconsidered **only if**:
1. All `5` pending OEM manuals are verified and ingested into `knowledge/`.
2. Phase 14 retrieval achieves `Recall@5 >= 0.90` (e.g., via a neural bi-encoder).
3. Live Phase 17 benchmarking of a pretrained LLM (`OpenAICompatibleProvider`) shows reproducible, measurable deficits in structured JSON adherence, two-wheeler terminology, or abstention that prompt engineering (Option 1) fails to resolve.
