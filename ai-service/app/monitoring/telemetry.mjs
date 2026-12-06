function percentile(arr, p) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

/**
 * Privacy-conscious operational telemetry & structured logger.
 * Never logs raw user prompts, API keys, tokens, or PII.
 */
export class ServiceTelemetry {
  constructor() {
    this.counters = {
      requests_total: 0,
      errors_total: 0,
      rate_limited_total: 0,
      safety_stops_total: 0,
      domain_refusals_total: 0,
      abstentions_total: 0,
      tool_calls_total: 0,
      prompt_tokens_total: 0,
      completion_tokens_total: 0,
    };
    this.latencies = [];
  }

  recordOutcome({ requestId, route, statusCode, result, latencyMs, logEvents = false }) {
    this.counters.requests_total += 1;
    if (statusCode >= 400) this.counters.errors_total += 1;
    if (statusCode === 429) this.counters.rate_limited_total += 1;
    if (result?.status === 'safety_stop') this.counters.safety_stops_total += 1;
    if (result?.status === 'refused') this.counters.domain_refusals_total += 1;
    if (result?.abstained || result?.status === 'insufficient_evidence') this.counters.abstentions_total += 1;
    if (Array.isArray(result?.tools_used)) this.counters.tool_calls_total += result.tools_used.length;
    if (result?.metadata?.usage) {
      this.counters.prompt_tokens_total += result.metadata.usage.prompt_tokens || 0;
      this.counters.completion_tokens_total += result.metadata.usage.completion_tokens || 0;
    }

    if (typeof latencyMs === 'number') {
      this.latencies.push(latencyMs);
      if (this.latencies.length > 500) this.latencies.shift();
    }

    if (logEvents) {
      console.log(JSON.stringify({
        ts: new Date().toISOString(),
        request_id: requestId,
        route,
        status_code: statusCode,
        outcome: result?.status || 'error',
        intent: result?.intent || null,
        latency_ms: latencyMs,
      }));
    }
  }

  snapshot() {
    return {
      ...this.counters,
      p50_latency_ms: percentile(this.latencies, 50),
      p95_latency_ms: percentile(this.latencies, 95),
      uptime_seconds: Math.round(process.uptime()),
    };
  }
}
