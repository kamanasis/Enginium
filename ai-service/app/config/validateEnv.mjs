const VALID_ENVS = new Set(['development', 'test', 'staging', 'production']);

/**
 * Validates backend startup configuration without ever logging or exposing secrets.
 */
export function validateRuntimeConfig(env = process.env) {
  const errors = [];
  const nodeEnv = env.NODE_ENV || 'development';
  if (!VALID_ENVS.has(nodeEnv)) {
    errors.push(`Invalid NODE_ENV "${nodeEnv}". Expected development|test|staging|production.`);
  }

  const port = Number(env.PORT || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push(`Invalid PORT "${env.PORT}".`);
  }

  const provider = env.ENGINIUM_LLM_PROVIDER || 'offline-grounded-test-provider';
  const baseUrl = env.ENGINIUM_LLM_BASE_URL || 'https://api.openai.com/v1';
  const isLocalEndpoint = baseUrl.includes('127.0.0.1') || baseUrl.includes('localhost');

  if (provider === 'openai-compatible' && !isLocalEndpoint && !env.ENGINIUM_LLM_API_KEY && !env.OPENAI_API_KEY) {
    errors.push('ENGINIUM_LLM_API_KEY (or OPENAI_API_KEY) is required for non-local openai-compatible provider.');
  }

  const corsRaw = env.ENGINIUM_CORS_ORIGIN || 'http://localhost:5173';
  if (nodeEnv === 'production' && corsRaw.trim() === '*') {
    errors.push('Wildcard CORS (*) is forbidden in production.');
  }

  return {
    valid: errors.length === 0,
    errors,
    config: {
      nodeEnv,
      port,
      provider,
      corsOrigins: corsRaw.split(',').map((s) => s.trim()).filter(Boolean),
      rateLimitPerMinute: Math.max(1, Number(env.ENGINIUM_RATE_LIMIT_PER_MIN || 30)),
    },
  };
}
