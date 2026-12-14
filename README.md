# Foresight Intelligence

A standalone global intelligence portal for source-attributed events, hazard observations, market movement and vulnerability alerts.

## Scope
This repository owns the global map, event/news source adapters, market indicators, risk evidence views and forecast workspace. It is intentionally separate from the PFO wallet, link scanner, scenario studio, 4D Pi observatory, agent economy, cyber defense operations, Hermes hosting and community modules.

## Live sources
- USGS ComCat GeoJSON summary feed: recent earthquake observations.
- NASA EONET v3 GeoJSON: open natural-event observations.
- GDELT DOC 2.0: recent article discovery and publisher links.
- CISA KEV official JSON: known exploited vulnerability catalog.
- Binance public 24-hour ticker endpoint: selected digital-asset percentage movement only.

Every provider is isolated behind a bounded server-side adapter. Provider failure is shown as unavailable/partial, never as a zero count. Publication/observation time remains distinct from retrieval time.

## Map contract
The map plots only source-provided geospatial observations. The initial release does not invent bilateral flow lines, conflict zones, political borders, alert counts, risk scores or probabilities. Network-flow overlays remain hidden until backed by an authoritative dataset and an explicit provenance class. The 2D observation list remains available when WebGL is unavailable.

## Networks
Global public sources are network-neutral. Pi telemetry must be requested explicitly from the selected Mainnet or Testnet endpoint; no Mainnet account, receipt or entitlement data is copied into Testnet. No wallet signing, payments, PFO/PFOs settlement or agent actions are performed here.

## Local development
```bash
npm install
npm run dev
npm test
npm run build
```

Create environment values from `.env.example`. Do not commit secrets. Mainnet and Testnet endpoints must remain separate.

## Capability status
This branch introduces an isolated map-focused app and bounded public data adapters. It does not claim calibrated forecasts, continuous all-world surveillance, direct transaction provenance, or full historical coverage.
