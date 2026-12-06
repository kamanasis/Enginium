export const VALID_ANSWER_TYPES = new Set([
  'troubleshooting',
  'component_explanation',
  'maintenance',
  'specification',
  'safety_stop',
  'out_of_scope',
  'insufficient_evidence',
  'error',
]);

/**
 * Validates an LLM structured response against the Enginium schema AND against
 * the retrieved EvidencePackage so fabricated chunk_ids/source_ids are rejected.
 */
export function validateStructuredResponse(response, evidencePackage = null) {
  const errors = [];
  if (!response || typeof response !== 'object') {
    return { valid: false, errors: ['Response must be a JSON object'] };
  }

  const requiredStrings = ['status', 'answer_type', 'direct_answer', 'summary'];
  for (const key of requiredStrings) {
    if (typeof response[key] !== 'string' || response[key].trim().length === 0) {
      errors.push(`Missing or empty string field: ${key}`);
    }
  }

  if (!VALID_ANSWER_TYPES.has(response.answer_type)) {
    errors.push(`Invalid answer_type: ${response.answer_type}`);
  }

  const requiredArrays = [
    'possible_causes',
    'follow_up_questions',
    'safe_checks',
    'recommended_actions',
    'safety_warnings',
    'sources',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(response[key])) {
      errors.push(`Field ${key} must be an array`);
    }
  }

  if (typeof response.professional_help_required !== 'boolean') {
    errors.push('professional_help_required must be a boolean');
  }

  if (!response.uncertainty || typeof response.uncertainty.is_insufficient_evidence !== 'boolean') {
    errors.push('uncertainty.is_insufficient_evidence must be a boolean');
  }

  // Verify every cited source/chunk actually exists in the retrieved evidence
  if (evidencePackage && Array.isArray(evidencePackage.evidence)) {
    const validChunkIds = new Set(evidencePackage.evidence.map((e) => e.chunk_id));
    const validSourceIds = new Set(evidencePackage.evidence.map((e) => e.source_id));

    for (const src of response.sources || []) {
      if (!validChunkIds.has(src.chunk_id) || !validSourceIds.has(src.source_id)) {
        errors.push(`Unverified or fabricated citation: source=${src.source_id}, chunk=${src.chunk_id}`);
      }
    }

    for (const cause of response.possible_causes || []) {
      for (const eid of cause.evidence_ids || []) {
        if (!validChunkIds.has(eid)) {
          errors.push(`Fabricated evidence_id in possible_causes: ${eid}`);
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
