import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { DEFAULT_CONFIG, KNOWLEDGE_ROOT, STORAGE_ROOT } from '../app/config/settings.mjs';
import { ingestKnowledgeBase } from '../app/ingestion/ingest.mjs';
import { chunkDocuments } from '../app/chunking/chunker.mjs';
import { LocalTechnicalEmbedder, createEmbeddingProvider } from '../app/embeddings/provider.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';

// 1. Run Phase 13 validation gate first
const gate = spawnSync(process.execPath, [path.join(KNOWLEDGE_ROOT, 'scripts', 'validate_knowledge.mjs')], {
  encoding: 'utf8',
});
if (gate.status !== 0) {
  console.error('Aborted indexing: Phase 13 validation gate failed.');
  console.error(gate.stderr || gate.stdout);
  process.exit(1);
}

// 2. Ingest approved records
const ingestion = ingestKnowledgeBase(KNOWLEDGE_ROOT);
if (ingestion.rejectedRecords.length > 0) {
  console.warn('Skipped/rejected records during ingestion:', ingestion.rejectedRecords);
}

// 3. Semantic chunking
const chunks = chunkDocuments(ingestion.documents, DEFAULT_CONFIG.chunking);

// 4. Generate embeddings & persist vector + BM25 indexes
const embedder = createEmbeddingProvider(process.env);
const store = new PersistentIndexStore(STORAGE_ROOT);
const manifest = await store.buildAndSave({
  chunks,
  embedder,
  chunkingConfig: DEFAULT_CONFIG.chunking,
  knowledgeSnapshot: 'phase-13-v1',
});

console.log(JSON.stringify({
  ok: true,
  ingested_documents: ingestion.documents.length,
  rejected_during_ingestion: ingestion.rejectedRecords.length,
  duplicate_ids: ingestion.duplicateIds.length,
  chunks_indexed: manifest.chunk_count,
  embedding_model: manifest.embedding,
  content_checksum: manifest.content_checksum,
}, null, 2));
