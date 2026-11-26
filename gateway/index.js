process.env.OTEL_SERVICE_NAME = 'gateway-service';
require('../shared/tracing');
const express = require('express');
const { trace } = require('@opentelemetry/api');

const app = express();
const ORDERS_URL = process.env.ORDERS_URL || 'http://localhost:3001';

app.get('/order/:sku', async (req, res) => {
  const span = trace.getActiveSpan();
  span?.setAttribute('app.sku', req.params.sku);
  try {
    const r = await fetch(`${ORDERS_URL}/orders/${req.params.sku}`);
    res.status(r.status).json({ service: 'gateway', downstream: await r.json() });
  } catch (e) {
    span?.recordException(e);
    res.status(502).json({ error: e.message });
  }
});

app.listen(3000, () => console.log('gateway on :3000'));
