/**
 * Builds traceable citation records from chunk metadata.
 * Never fabricates URLs or document names; marks missing locations explicitly unavailable.
 */
export function buildCitation(metadata, sourceRegistryMap = null) {
  const sourceIds = Array.isArray(metadata.source_ids) ? metadata.source_ids : [];
  const primarySourceId = sourceIds[0] || 'unavailable';
  const sourceEntry = sourceRegistryMap?.get(primarySourceId);

  return {
    source_id: primarySourceId,
    source_title: sourceEntry?.title || metadata.title || 'Unavailable',
    document_id: metadata.document_id || 'Unavailable',
    record_id: metadata.record_id || 'Unavailable',
    source_location: metadata.page_or_section || 'Unavailable',
    file_path: metadata.file_path || 'Unavailable',
    verification_status: metadata.verification_status || 'Unavailable',
  };
}
