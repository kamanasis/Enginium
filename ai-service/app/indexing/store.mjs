import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONFIG, STORAGE_ROOT } from '../config/settings.mjs';

export function tokenizeKeywordText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/**
 * Persistent local vector + BM25 index store with manifest versioning,
 * model-compatibility verification, rebuilds, and document deletion/replacement.
 */
export class PersistentIndexStore {
  constructor(storageRoot = STORAGE_ROOT) {
    this.storageRoot = storageRoot;
    this.vectorPath = path.join(storageRoot, 'vector_index.json');
    this.bm25Path = path.join(storageRoot, 'bm25_index.json');
    this.manifestPath = path.join(storageRoot, 'index_manifest.json');
  }

  async buildAndSave({ chunks, embedder, chunkingConfig = DEFAULT_CONFIG.chunking, knowledgeSnapshot = 'phase-13' }) {
    fs.mkdirSync(this.storageRoot, { recursive: true });
    const vectors = await embedder.embedDocuments(chunks.map((c) => c.content));

    const vectorRecords = chunks.map((chunk, i) => ({
      chunk_id: chunk.chunk_id,
      vector: vectors[i],
      metadata: {
        chunk_id: chunk.chunk_id,
        document_id: chunk.document_id,
        record_id: chunk.record_id,
        file_path: chunk.file_path,
        source_ids: chunk.source_ids,
        title: chunk.title,
        doc_kind: chunk.doc_kind,
        section_title: chunk.section_title,
        vehicle_types: chunk.vehicle_types,
        manufacturer: chunk.manufacturer,
        vehicle_models: chunk.vehicle_models,
        vehicle_generation: chunk.vehicle_generation,
        applicable_model_years: chunk.applicable_model_years,
        system: chunk.system,
        components: chunk.components,
        verification_status: chunk.verification_status,
        safety_classification: chunk.safety_classification,
        page_or_section: chunk.page_or_section,
      },
      content: chunk.content,
    }));

    // Build BM25 statistics
    const docFreq = {};
    const bm25Docs = chunks.map((chunk) => {
      const tokens = tokenizeKeywordText(`${chunk.title} ${chunk.section_title} ${chunk.components.join(' ')} ${chunk.content}`);
      const tf = {};
      for (const tok of tokens) {
        tf[tok] = (tf[tok] || 0) + 1;
      }
      for (const uniqueTok of Object.keys(tf)) {
        docFreq[uniqueTok] = (docFreq[uniqueTok] || 0) + 1;
      }
      return {
        chunk_id: chunk.chunk_id,
        length: tokens.length,
        tf,
      };
    });

    const avgDocLength = bm25Docs.length > 0
      ? bm25Docs.reduce((acc, d) => acc + d.length, 0) / bm25Docs.length
      : 0;

    const uniqueDocs = new Set(chunks.map((c) => c.document_id)).size;
    const contentHash = crypto
      .createHash('sha256')
      .update(chunks.map((c) => `${c.chunk_id}:${c.content}`).join('\n'))
      .digest('hex')
      .slice(0, 16);

    const manifest = {
      index_version: DEFAULT_CONFIG.indexVersion,
      knowledge_snapshot: knowledgeSnapshot,
      content_checksum: contentHash,
      embedding: embedder.getMetadata(),
      chunking: chunkingConfig,
      document_count: uniqueDocs,
      chunk_count: chunks.length,
      created_at: new Date().toISOString(),
      validation_status: 'valid',
    };

    fs.writeFileSync(this.vectorPath, `${JSON.stringify({ records: vectorRecords })}\n`, 'utf8');
    fs.writeFileSync(this.bm25Path, `${JSON.stringify({ avgDocLength, docFreq, docs: bm25Docs })}\n`, 'utf8');
    fs.writeFileSync(this.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

    return manifest;
  }

  load(expectedEmbedder = null) {
    if (!fs.existsSync(this.manifestPath) || !fs.existsSync(this.vectorPath) || !fs.existsSync(this.bm25Path)) {
      throw new Error('Index files missing. Run build_index first.');
    }
    const manifest = JSON.parse(fs.readFileSync(this.manifestPath, 'utf8'));
    if (expectedEmbedder) {
      const meta = expectedEmbedder.getMetadata();
      if (manifest.embedding.model !== meta.model || manifest.embedding.dimensions !== meta.dimensions) {
        throw new Error(
          `Embedding model mismatch (index=${manifest.embedding.model}/${manifest.embedding.dimensions}, active=${meta.model}/${meta.dimensions}). Rebuild index.`,
        );
      }
    }
    const vectorData = JSON.parse(fs.readFileSync(this.vectorPath, 'utf8'));
    const bm25Data = JSON.parse(fs.readFileSync(this.bm25Path, 'utf8'));
    return { manifest, records: vectorData.records, bm25: bm25Data };
  }

  /**
   * Deletes all chunks belonging to a stale document_id and persists updated indexes.
   */
  deleteDocument(documentId) {
    const { manifest, records, bm25 } = this.load();
    const keptRecords = records.filter((r) => r.metadata.document_id !== documentId);
    const keptIds = new Set(keptRecords.map((r) => r.chunk_id));
    const keptBm25Docs = bm25.docs.filter((d) => keptIds.has(d.chunk_id));

    const docFreq = {};
    for (const d of keptBm25Docs) {
      for (const tok of Object.keys(d.tf)) {
        docFreq[tok] = (docFreq[tok] || 0) + 1;
      }
    }
    const avgDocLength = keptBm25Docs.length > 0
      ? keptBm25Docs.reduce((acc, d) => acc + d.length, 0) / keptBm25Docs.length
      : 0;

    manifest.chunk_count = keptRecords.length;
    manifest.document_count = new Set(keptRecords.map((r) => r.metadata.document_id)).size;
    fs.writeFileSync(this.vectorPath, `${JSON.stringify({ records: keptRecords })}\n`, 'utf8');
    fs.writeFileSync(this.bm25Path, `${JSON.stringify({ avgDocLength, docFreq, docs: keptBm25Docs })}\n`, 'utf8');
    fs.writeFileSync(this.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    return manifest;
  }
}
