# Structured Response Schema (`app/schemas/response.mjs`)

Every LLM response must parse as valid JSON containing:
- `status` (`success` | `refused` | `safety_stop` | `insufficient_evidence` | `error`)
- `answer_type` (`troubleshooting` | `component_explanation` | `maintenance` | `specification` | `safety_stop` | `out_of_scope` | `insufficient_evidence` | `error`)
- `direct_answer`, `summary`
- `possible_causes[]` (`cause`, `explanation`, `evidence_ids[]`)
- `follow_up_questions[]`, `safe_checks[]`, `recommended_actions[]`, `safety_warnings[]`
- `professional_help_required` (boolean)
- `sources[]` (`source_id`, `document_id`, `chunk_id`, `title`, `location`)
- `uncertainty` (`is_insufficient_evidence`, `explanation`)

`validateStructuredResponse()` rejects any response with missing fields, invalid JSON, or fabricated `chunk_id`/`source_id` not present in the Phase 14 `EvidencePackage`.
