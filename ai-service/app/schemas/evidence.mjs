export const VALID_VEHICLE_TYPES = new Set(['motorcycle', 'scooter', 'both']);
export const APPROVED_STATUSES = new Set(['verified', 'enginium_catalogue']);
export const VALID_SAFETY_TIERS = new Set(['beginner', 'intermediate', 'professional', 'critical_stop']);

/**
 * Validates that a normalized ingested document retains all required lineage fields.
 */
export function validateIngestedDocument(doc) {
  const required = [
    'document_id',
    'record_id',
    'file_path',
    'source_ids',
    'title',
    'vehicle_types',
    'verification_status',
    'safety_classification',
    'content_blocks',
  ];
  const missing = required.filter((k) => doc[k] === undefined || doc[k] === null || doc[k] === '');
  if (missing.length > 0) {
    return { valid: false, reason: `Missing required fields: ${missing.join(', ')}` };
  }
  if (!APPROVED_STATUSES.has(doc.verification_status)) {
    return { valid: false, reason: `Unapproved verification_status: ${doc.verification_status}` };
  }
  if (!VALID_SAFETY_TIERS.has(doc.safety_classification)) {
    return { valid: false, reason: `Invalid safety_classification: ${doc.safety_classification}` };
  }
  for (const vt of doc.vehicle_types) {
    if (!VALID_VEHICLE_TYPES.has(vt)) {
      return { valid: false, reason: `Unsupported vehicle_type: ${vt}` };
    }
  }
  if (!Array.isArray(doc.source_ids) || doc.source_ids.length === 0) {
    return { valid: false, reason: 'Missing source_ids' };
  }
  return { valid: true };
}
