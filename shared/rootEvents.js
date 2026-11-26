// Turns EVERY root span (gateway entry span) into a New Relic custom event "RootSpan"
// via the Event API, independent of whether the trace itself is sampled/exported.
const { diag, context, SpanKind } = require('@opentelemetry/api');
const { suppressTracing } = require('@opentelemetry/core');

const hrToMs = ([s, ns]) => s * 1e3 + ns / 1e6;

class RootEventProcessor {
  constructor({ serviceName, licenseKey, accountId, otlpEndpoint, eventsUrl, flushMs = 5000, maxBatch = 200 }) {
    const eu = /eu01/.test(otlpEndpoint || '');
    this.url =
      eventsUrl ||
      `https://insights-collector${eu ? '.eu01.nr-data.net' : '.newrelic.com'}/v1/accounts/${accountId}/events`;
    this.enabled = Boolean(accountId && licenseKey) || Boolean(eventsUrl);
    if (!this.enabled) console.warn('[otel] NEW_RELIC_ACCOUNT_ID not set - RootSpan events disabled');
    this.key = licenseKey;
    this.service = serviceName;
    this.maxBatch = maxBatch;
    this.buf = [];
    this.timer = setInterval(() => this.flush(), flushMs);
    this.timer.unref();
  }

  onStart() {}

  onEnd(span) {
    if (!this.enabled || span.parentSpanId || span.kind !== SpanKind.SERVER) return; // inbound-request roots only
    const a = span.attributes;
    const status = a['http.status_code'] ?? a['http.response.status_code'];
    this.buf.push({
      eventType: 'OtelTransaction',
      timestamp: Math.round(hrToMs(span.startTime)),
      'service.name': this.service,
      name: span.name,
      traceId: span.spanContext().traceId,
      spanId: span.spanContext().spanId,
      durationMs: hrToMs(span.duration),
      'http.method': a['http.method'] ?? a['http.request.method'],
      'http.route': a['http.route'],
      'http.target': a['http.target'] ?? a['url.path'],
      'http.status_code': status,
      error: span.status.code === 2 || Number(status) >= 500,
      'sampling.full_trace': a['sampling.full_trace'] === true,
    });
    if (this.buf.length >= this.maxBatch) this.flush();
  }

  async flush() {
    if (!this.buf.length) return;
    const batch = this.buf.splice(0);
    try {
      // suppressTracing: don't let our own POST become a traced root span (feedback loop)
      const r = await context.with(suppressTracing(context.active()), () =>
        fetch(this.url, {
          method: 'POST',
          headers: { 'Api-Key': this.key || '', 'Content-Type': 'application/json' },
          body: JSON.stringify(batch),
        })
      );
      if (!r.ok) diag.warn(`RootSpan event post failed: HTTP ${r.status}`);
    } catch (e) {
      diag.warn(`RootSpan event post error: ${e.message}`);
    }
  }

  forceFlush() { return this.flush(); }
  async shutdown() { clearInterval(this.timer); await this.flush(); }
}

module.exports = { RootEventProcessor };
