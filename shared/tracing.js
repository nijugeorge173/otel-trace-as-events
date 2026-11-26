// Loaded first via `require('../shared/tracing')` in each service.
// Load .env if present (Node 20.12+), so a copied .env.example works
try { process.loadEnvFile(require('path').join(__dirname, '..', '.env')); } catch {}
const { diag, DiagConsoleLogger, DiagLogLevel } = require('@opentelemetry/api');
// Export failures (bad key, wrong region, network) are otherwise silent
diag.setLogger(new DiagConsoleLogger(), DiagLogLevel[process.env.OTEL_LOG_LEVEL || 'WARN']);
const { NodeSDK } = require('@opentelemetry/sdk-node');
const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-proto');
const { OTLPMetricExporter } = require('@opentelemetry/exporter-metrics-otlp-proto');
const { PeriodicExportingMetricReader, AggregationTemporality } = require('@opentelemetry/sdk-metrics');
const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');
const { Resource } = require('@opentelemetry/resources');
const { ATTR_SERVICE_NAME } = require('@opentelemetry/semantic-conventions');

const key = process.env.NEW_RELIC_LICENSE_KEY;
if (!key) console.warn('[otel] NEW_RELIC_LICENSE_KEY not set - telemetry will be rejected');

const base = (process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'https://otlp.nr-data.net').replace(/\/$/, '');
const headers = { 'api-key': key || '' };

const { RootPlusRatioSampler } = require('./sampler');
const ratio = parseFloat(process.env.SAMPLE_RATIO ?? '0.05');

const { BatchSpanProcessor } = require('@opentelemetry/sdk-trace-base');
const { RootEventProcessor } = require('./rootEvents');
const serviceName = process.env.OTEL_SERVICE_NAME || 'unknown-service';

const sdk = new NodeSDK({
  sampler: new RootPlusRatioSampler(ratio),
  resource: new Resource({ [ATTR_SERVICE_NAME]: process.env.OTEL_SERVICE_NAME || 'unknown-service' }),
  spanProcessors: [
    new BatchSpanProcessor(new OTLPTraceExporter({ url: `${base}/v1/traces`, headers })),
    new RootEventProcessor({
      serviceName,
      licenseKey: key,
      accountId: process.env.NEW_RELIC_ACCOUNT_ID,
      otlpEndpoint: base,
      eventsUrl: process.env.NEW_RELIC_EVENTS_URL,
    }),
  ],
  metricReader: new PeriodicExportingMetricReader({
    exporter: new OTLPMetricExporter({
      url: `${base}/v1/metrics`,
      headers,
      temporalityPreference: AggregationTemporality.DELTA,
    }),
    exportIntervalMillis: 15000,
  }),
  instrumentations: [getNodeAutoInstrumentations({ '@opentelemetry/instrumentation-fs': { enabled: false } })],
});

sdk.start();
process.on('SIGTERM', () => sdk.shutdown().finally(() => process.exit(0)));
process.on('SIGINT', () => sdk.shutdown().finally(() => process.exit(0)));
