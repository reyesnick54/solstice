# SunRey public API specifications

Canonical machine-readable definitions for the developer platform.

- `sunrey-chain-v1.openapi.yaml` — chain, accounts, assets, fees, validators, governance, oracles, productive economy, machine economy, interoperability, transactions, events
- `sunrey-exchange-v1.openapi.yaml` — SunRey Exchange v1
- `sunrey-events-v1.md` — versioned event subscriptions and resume
- `sunrey-developer-platform-v1.openapi.yaml` — application registry, credentials, webhooks, sandbox, usage
- `sunrey-consumer-platform-v1.openapi.yaml` — consumer/platform BFF for frontend and Lovable (Phase B)
- `sunrey-webhooks-v1.json` — versioned webhook event and signing schema
- `sunrey-sdk-vectors-v1.json` — cross-language identifiers
- `sunrey-consumer-bff-v1.openapi.yaml` — Consumer BFF / Lovable orchestration API (`/api/v1`), including Phase C payments and recipients. Not the chain `/v1` gateway.
- `sunrey-integrity-v1.openapi.yaml` — SkyRey Civic Integrity Protocol read API (`/v1/integrity`)
- `sunrey-civic-v1.openapi.yaml` — Wave 9 civic platform API (`/api/v1/civic/*`). See `docs/architecture/SKYREY_WAVE9_API_PLATFORM.md`.
- `sunrey-civic-verifier-v1.openapi.yaml` — Verifier-plane companion spec.

Public API version: **v1**

Compatibility classes: `BACKWARD_COMPATIBLE`, `DEPRECATED`, `BREAKING_CHANGE`.

A protocol upgrade does not automatically imply an API breaking change.