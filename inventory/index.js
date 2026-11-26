process.env.OTEL_SERVICE_NAME = 'inventory-service';
require('../shared/tracing');
const express = require('express');
const { trace } = require('@opentelemetry/api');

const app = express();
const tracer = trace.getTracer('inventory');
const STOCK = { apple: 12, banana: 0, cherry: 40 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

app.get('/stock/:sku', async (req, res) => {
  await tracer.startActiveSpan('inventory.lookup', async (span) => {
    span.setAttribute('app.sku', req.params.sku);
    await sleep(20 + Math.random() * 80); // simulate DB latency
    const quantity = STOCK[req.params.sku];
    span.end();
    if (quantity === undefined) return res.status(404).json({ error: 'unknown sku' });
    res.json({ service: 'inventory', sku: req.params.sku, quantity });
  });
});

app.listen(3002, () => console.log('inventory on :3002'));
