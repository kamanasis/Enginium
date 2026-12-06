import { DEFAULT_CONFIG } from '../config/settings.mjs';

function splitLongText(text, maxChars, overlapChars) {
  if (text.length <= maxChars) return [text];
  const lines = text.split('\n');
  const segments = [];
  let current = '';

  for (const line of lines) {
    const candidate = current ? `${current}\n${line}` : line;
    if (candidate.length > maxChars && current.length > 0) {
      segments.push(current);
      const tail = overlapChars > 0 ? current.slice(-overlapChars) : '';
      current = tail ? `${tail}\n${line}` : line;
    } else {
      current = candidate;
    }
  }
  if (current) segments.push(current);
  return segments;
}

/**
 * Structure-aware semantic chunker:
 * - Splits along logical sections/blocks rather than arbitrary byte offsets.
 * - Preserves safety warnings alongside every segment of a procedure.
 * - Never mixes vehicle-specific blocks from different models in one chunk.
 */
export function chunkDocuments(documents, config = DEFAULT_CONFIG.chunking) {
  const maxChunkChars = config.maxChunkChars ?? 1400;
  const overlapChars = config.overlapChars ?? 120;
  const chunks = [];

  for (const doc of documents) {
    let chunkSeq = 0;
    for (const block of doc.content_blocks || []) {
      const baseText = block.text || '';
      const safetySuffix = block.safety_note ? `\n[SAFETY]: ${block.safety_note}` : '';
      const availableChars = Math.max(200, maxChunkChars - safetySuffix.length);
      const segments = splitLongText(baseText, availableChars, overlapChars);

      const applicableModels = Array.isArray(block.vehicle_scope_override)
        ? block.vehicle_scope_override
        : (doc.vehicle_models || []);

      for (const seg of segments) {
        chunkSeq += 1;
        const chunkId = `${doc.document_id}__c${String(chunkSeq).padStart(3, '0')}`;
        const fullContent = `${block.section_title}\n${seg}${safetySuffix}`.trim();

        chunks.push({
          chunk_id: chunkId,
          document_id: doc.document_id,
          record_id: doc.record_id,
          file_path: doc.file_path,
          source_ids: doc.source_ids,
          title: doc.title,
          doc_kind: doc.doc_kind,
          section_title: block.section_title,
          content: fullContent,
          vehicle_types: doc.vehicle_types,
          manufacturer: doc.manufacturer,
          vehicle_models: applicableModels,
          vehicle_generation: doc.vehicle_generation,
          applicable_model_years: doc.applicable_model_years || [],
          system: doc.system,
          components: doc.components || [],
          verification_status: doc.verification_status,
          safety_classification: doc.safety_classification,
          page_or_section: doc.page_or_section || block.section_title,
        });
      }
    }
  }

  return chunks;
}
