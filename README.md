# NR microservices (OpenTelemetry -> New Relic)

Chain: `gateway :3000` -> `orders :3001` -> `inventory :3002`

    npm install
    export NEW_RELIC_LICENSE_KEY=<license key>
    export OTEL_EXPORTER_OTLP_ENDPOINT=https://otlp.nr-data.net   # EU: https://otlp.eu01.nr-data.net
    npm start
    curl localhost:3000/order/apple     # also try banana (409) and nope (404)

In New Relic: APM & Services - OpenTelemetry -> gateway-service / orders-service / inventory-service,
or Distributed Tracing to see the 3-hop trace.
