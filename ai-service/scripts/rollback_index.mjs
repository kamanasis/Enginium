import { STORAGE_ROOT } from '../app/config/settings.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';

const backupSlug = process.argv[2] || 'enginium-tech-ngram-384';
const store = new PersistentIndexStore(STORAGE_ROOT);
const manifest = store.rollback(backupSlug);

console.log(JSON.stringify({
  ok: true,
  restored_manifest: manifest,
  required_env_note: manifest.embedding.provider === 'local-technical-ngram-v1'
    ? 'Set ENGINIUM_EMBEDDING_PROVIDER=ngram before starting the service or running tests.'
    : `Set ENGINIUM_EMBEDDING_PROVIDER=${manifest.embedding.provider} and ENGINIUM_EMBEDDING_MODEL=${manifest.embedding.model}.`,
}, null, 2));
