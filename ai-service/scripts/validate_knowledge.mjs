import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { KNOWLEDGE_ROOT } from '../app/config/settings.mjs';

const validatorPath = path.join(KNOWLEDGE_ROOT, 'scripts', 'validate_knowledge.mjs');
const result = spawnSync(process.execPath, [validatorPath], { stdio: 'inherit' });
if (result.status !== 0) {
  console.error('Phase 13 knowledge gate FAILED.');
  process.exit(result.status ?? 1);
}
console.log('Phase 13 knowledge gate PASSED.');
