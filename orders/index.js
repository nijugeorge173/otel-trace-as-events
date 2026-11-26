process.env.OTEL_SERVICE_NAME = 'orders-service';
require('../shared/tracing');
const express = require('express');
const { trace, metrics } = require('@opentelemetry/api');

const app = express();
const INVENTORY_URL = process.env.INVENTORY_URL || 'http://localhost:3002';
const tracer = trace.getTracer('orders');
const ordersCounter = metrics.getMeter('orders').createCounter('orders.created', { description: 'Orders processed' });

app.get('/orders/:sku', async (req, res) => {
  await tracer.startActiveSpan('orders.process', async (span) => {
    span.setAttribute('app.sku', req.params.sku);
    try {
      const r = await fetch(`${INVENTORY_URL}/stock/${req.params.sku}`);
      const stock = await r.json();
      const ok = r.ok && stock.quantity > 0;
      ordersCounter.add(1, { 'order.success': ok });
      res.status(ok ? 200 : 409).json({
        service: 'orders',
        orderId: Math.random().toString(36).slice(2, 10),
        accepted: ok,
        inventory: stock,
      });
    } catch (e) {
      span.recordException(e);
      res.status(502).json({ error: e.message });
    } finally {
      span.end();
    }
  });
});

app.listen(3001, () => console.log('orders on :3001'));
