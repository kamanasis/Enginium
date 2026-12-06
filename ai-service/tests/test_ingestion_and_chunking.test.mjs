import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ingestKnowledgeBase } from '../app/ingestion/ingest.mjs';
import { validateIngestedDocument } from '../app/schemas/evidence.mjs';
import { chunkDocuments } from '../app/chunking/chunker.mjs';
import { KNOWLEDGE_ROOT } from '../app/config/settings.mjs';

test('1. Ingestion of valid Phase 13 documents succeeds with zero duplicates', () => {
  const res = ingestKnowledgeBase(KNOWLEDGE_ROOT);
  assert.equal(res.documents.length, 124);
  assert.equal(res.duplicateIds.length, 0);
  assert.equal(res.rejectedRecords.length, 0);
});

test('2. Rejection of malformed records via validateIngestedDocument', () => {
  const bad = validateIngestedDocument({ document_id: 'x', title: '' });
  assert.equal(bad.valid, false);
  assert.match(bad.reason, /Missing required fields/);
});

test('3. Exclusion of unverified/pending/rejected sources during validation and ingestion', () => {
  const pendingCheck = validateIngestedDocument({
    document_id: 'doc-pending',
    record_id: 'doc-pending',
    file_path: 'knowledge/pending.json',
    source_ids: ['src-pending-honda-activa-6g-om'],
    title: 'Pending Doc',
    vehicle_types: ['scooter'],
    verification_status: 'pending_verification',
    safety_classification: 'beginner',
    content_blocks: [{ section_title: 'S', text: 'T' }],
  });
  assert.equal(pendingCheck.valid, false);
  assert.match(pendingCheck.reason, /Unapproved verification_status/);

  // Also test temp knowledge dir with a pending record injected
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eng-ingest-'));
  try {
    fs.cpSync(KNOWLEDGE_ROOT, tmpDir, { recursive: true });
    const manIdxPath = path.join(tmpDir, 'manufacturer_manuals', 'index.json');
    const manIdx = JSON.parse(fs.readFileSync(manIdxPath, 'utf8'));
    manIdx.documents.push({
      document_id: 'unverified-manual',
      verification_status: 'pending_verification',
      file: 'documents/hero-splendor-plus-fi-om-2021.json',
    });
    fs.writeFileSync(manIdxPath, JSON.stringify(manIdx), 'utf8');

    const res = ingestKnowledgeBase(tmpDir);
    assert.ok(res.rejectedRecords.some((r) => r.document_id === 'unverified-manual'));
    assert.equal(res.documents.some((d) => d.document_id === 'man-unverified-manual'), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('4. Duplicate document detection rejects second copy', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eng-dup-'));
  try {
    fs.cpSync(KNOWLEDGE_ROOT, tmpDir, { recursive: true });
    const trbIdxPath = path.join(tmpDir, 'troubleshooting', 'index.json');
    const trbIdx = JSON.parse(fs.readFileSync(trbIdxPath, 'utf8'));
    trbIdx.records.push(trbIdx.records[0]);
    fs.writeFileSync(trbIdxPath, JSON.stringify(trbIdx), 'utf8');

    const res = ingestKnowledgeBase(tmpDir);
    assert.ok(res.duplicateIds.includes(trbIdx.records[0].record_id));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('5. Chunk metadata preservation and safety warning attachment', () => {
  const res = ingestKnowledgeBase(KNOWLEDGE_ROOT);
  const chunks = chunkDocuments(res.documents, { maxChunkChars: 500, overlapChars: 60 });
  assert.ok(chunks.length > res.documents.length);
  for (const c of chunks) {
    assert.ok(c.chunk_id);
    assert.ok(c.document_id);
    assert.ok(c.source_ids.length > 0);
    assert.ok(c.verification_status);
    assert.ok(c.safety_classification);
  }
  const chainChunks = chunks.filter((c) => c.document_id === 'mnt-drive-chain');
  assert.ok(chainChunks.length >= 1);
  assert.ok(chainChunks.every((c) => c.content.includes('[SAFETY]:')));
});
