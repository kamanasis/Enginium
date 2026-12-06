import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  LocalTechnicalEmbedder,
  MockEmbeddingProvider,
  NeuralEmbeddingProvider,
  createEmbeddingProvider,
} from '../app/embeddings/provider.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';
import { chunkDocuments } from '../app/chunking/chunker.mjs';
import { ingestKnowledgeBase } from '../app/ingestion/ingest.mjs';
import { KNOWLEDGE_ROOT } from '../app/config/settings.mjs';

test('6. Embedding dimension consistency across Mock and LocalTechnical embedders', async () => {
  const mock = new MockEmbeddingProvider(16);
  const vecs = await mock.embedDocuments(['spark plug misfire', 'cvt belt grinding']);
  assert.equal(vecs.length, 2);
  assert.equal(vecs[0].length, 16);
  assert.equal(vecs[1].length, 16);

  const local = new LocalTechnicalEmbedder();
  const qVec = await local.embedQuery('scooter grinding noise');
  assert.equal(qVec.length, 384);
});

test('7 & 8. Persistent index creation, rebuilding, model-mismatch check, and stale deletion', async () => {
  const tmpStoreDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eng-idx-'));
  try {
    const ing = ingestKnowledgeBase(KNOWLEDGE_ROOT);
    const docs = ing.documents.slice(0, 8);
    const chunks = chunkDocuments(docs);
    const embedder = new MockEmbeddingProvider(16);
    const store = new PersistentIndexStore(tmpStoreDir);

    const manifest1 = await store.buildAndSave({ chunks, embedder, knowledgeSnapshot: 'test-1' });
    assert.equal(manifest1.chunk_count, chunks.length);
    assert.equal(manifest1.embedding.dimensions, 16);

    const loaded = store.load(embedder);
    assert.equal(loaded.records.length, chunks.length);

    // Mismatch embedder dimensions must throw and force rebuild
    const otherEmbedder = new LocalTechnicalEmbedder();
    assert.throws(() => store.load(otherEmbedder), /Embedding model mismatch/);

    // Delete one document and verify stale chunks removed
    const targetDocId = docs[0].document_id;
    const afterDel = store.deleteDocument(targetDocId);
    assert.ok(afterDel.chunk_count < chunks.length);
    const reloaded = store.load(embedder);
    assert.equal(reloaded.records.some((r) => r.metadata.document_id === targetDocId), false);

    // Rebuild restores full count
    const manifest2 = await store.buildAndSave({ chunks, embedder, knowledgeSnapshot: 'test-rebuild' });
    assert.equal(manifest2.chunk_count, chunks.length);

    // Backup + rollback verification
    const ngramEmbedder = createEmbeddingProvider({ ENGINIUM_EMBEDDING_PROVIDER: 'ngram' });
    await store.buildAndSave({ chunks, embedder: ngramEmbedder, knowledgeSnapshot: 'test-ngram' });
    const rolledBack = store.rollback('mock-v1');
    assert.equal(rolledBack.embedding.model, 'mock-v1');
  } finally {
    fs.rmSync(tmpStoreDir, { recursive: true, force: true });
  }
});

test('Neural provider configuration, invalid input, and model-loading failure handling', async () => {
  const ngram = createEmbeddingProvider({ ENGINIUM_EMBEDDING_PROVIDER: 'ngram' });
  assert.equal(ngram.modelName, 'enginium-tech-ngram-384');

  const neural = createEmbeddingProvider({ ENGINIUM_EMBEDDING_PROVIDER: 'neural' });
  assert.equal(neural.modelName, 'Xenova/bge-small-en-v1.5');
  assert.equal(neural.dimensions, 384);

  assert.throws(() => createEmbeddingProvider({ ENGINIUM_EMBEDDING_PROVIDER: 'unknown-xyz' }), /Unsupported ENGINIUM_EMBEDDING_PROVIDER/);

  await assert.rejects(() => neural.embedQuery('   '), /non-empty string/);

  const badModel = new NeuralEmbeddingProvider({ modelName: 'nonexistent-org/nonexistent-model-xyz-999', dimensions: 384 });
  await assert.rejects(() => badModel.embedOne('test'), /Failed to initialize neural embedding model/);
});

test('PersistentIndexStore.load rejects provider mismatch even when dimensions match (384 == 384)', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enginium-provider-mismatch-'));
  try {
    const tmpStore = new PersistentIndexStore(tmpDir);
    const ing = ingestKnowledgeBase(KNOWLEDGE_ROOT);
    const chunks = chunkDocuments(ing.documents.slice(0, 1));
    const ngramEmbedder = createEmbeddingProvider({ ENGINIUM_EMBEDDING_PROVIDER: 'ngram' });
    await tmpStore.buildAndSave({
      chunks,
      embedder: ngramEmbedder,
      knowledgeSnapshot: 'test-mismatch',
    });

    const neuralEmbedder = createEmbeddingProvider({ ENGINIUM_EMBEDDING_PROVIDER: 'neural' });
    assert.equal(ngramEmbedder.dimensions, neuralEmbedder.dimensions);
    assert.throws(
      () => tmpStore.load(neuralEmbedder),
      /Embedding model mismatch/,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
