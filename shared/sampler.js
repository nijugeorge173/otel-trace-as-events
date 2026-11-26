// "5% full traces + root span of everything else"
//  - Root span (gateway) is always recorded; exported as a span only for the kept traces
//    (every root span becomes a RootSpan custom event separately - see rootEvents.js).
//  - At the root, a trace-ID ratio picks the SAMPLE_RATIO (default 5%) of traces to keep in full.
//  - The decision rides in W3C tracestate (nrsample=1|0), so orders/inventory and any
//    child span follow it: kept in full traces, dropped otherwise.
const { trace, createTraceState } = require('@opentelemetry/api');
const { SamplingDecision, TraceIdRatioBasedSampler } = require('@opentelemetry/sdk-trace-base');

const KEY = 'nrsample';

class RootPlusRatioSampler {
  constructor(ratio) {
    this.ratio = ratio;
    this.ratioSampler = new TraceIdRatioBasedSampler(ratio);
  }

  shouldSample(context, traceId, name, kind, attributes, links) {
    const parent = trace.getSpanContext(context);
    const flag = parent && trace.isSpanContextValid(parent) ? parent.traceState?.get(KEY) : undefined;

    if (flag !== undefined) {
      // Child / downstream span: follow the root's decision
      return {
        decision: flag === '1' ? SamplingDecision.RECORD_AND_SAMPLED : SamplingDecision.NOT_RECORD,
        traceState: parent.traceState,
      };
    }

    // Root span (no decision yet). Full traces are exported (RECORD_AND_SAMPLED).
    // Others are RECORD only: not exported as a span, but still seen by span processors
    // (that's how RootEventProcessor turns them into a custom event).
    const full =
      this.ratioSampler.shouldSample(context, traceId, name, kind, attributes, links).decision ===
      SamplingDecision.RECORD_AND_SAMPLED;
    return {
      decision: full ? SamplingDecision.RECORD_AND_SAMPLED : SamplingDecision.RECORD,
      attributes: { 'sampling.full_trace': full },
      traceState: createTraceState(`${KEY}=${full ? 1 : 0}`),
    };
  }

  toString() {
    return `RootPlusRatioSampler{${this.ratio}}`;
  }
}

module.exports = { RootPlusRatioSampler, KEY };
