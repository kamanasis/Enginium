import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { STORAGE_ROOT } from '../config/settings.mjs';

export const VALID_FEEDBACK_CATEGORIES = new Set([
  'helpful',
  'not_helpful',
  'incorrect_technical_information',
  'wrong_vehicle_or_variant',
  'unsupported_answer',
  'missing_citation_or_evidence',
  'unsafe_recommendation',
  'other',
]);

/**
 * Lightweight, privacy-conscious pilot feedback store.
 * Feedback is strictly queued as `pending_human_review` and NEVER auto-modifies
 * the knowledge base, RAG index, prompts, or safety rules.
 */
export class PilotFeedbackStore {
  constructor(filePath = path.join(STORAGE_ROOT, 'pilot_feedback.jsonl')) {
    this.filePath = filePath;
  }

  record(payload = {}) {
    const requestId = typeof payload.request_id === 'string' && payload.request_id.trim()
      ? payload.request_id.trim().slice(0, 64)
      : null;
    if (!requestId) {
      throw new Error('Missing or invalid request_id.');
    }

    const category = String(payload.category || '').trim().toLowerCase();
    if (!VALID_FEEDBACK_CATEGORIES.has(category)) {
      throw new Error(`Invalid feedback category "${category}".`);
    }

    const explanation = typeof payload.explanation === 'string'
      ? payload.explanation.trim().slice(0, 500)
      : null;

    const record = {
      feedback_id: `fb-${crypto.randomUUID()}`,
      request_id: requestId,
      category,
      explanation: explanation || null,
      vehicle_id: typeof payload.vehicle_id === 'string' ? payload.vehicle_id.slice(0, 48) : null,
      response_mode: typeof payload.response_mode === 'string' ? payload.response_mode.slice(0, 32) : null,
      provider: typeof payload.provider === 'string' ? payload.provider.slice(0, 64) : null,
      model: typeof payload.model === 'string' ? payload.model.slice(0, 64) : null,
      review_status: 'pending_human_review',
      timestamp: new Date().toISOString(),
    };

    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.appendFileSync(this.filePath, `${JSON.stringify(record)}\n`, 'utf8');
    return record;
  }
}
