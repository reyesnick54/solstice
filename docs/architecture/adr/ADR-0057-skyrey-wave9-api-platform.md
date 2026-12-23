# ADR-0057: SkyRey Wave 9 API platform

## Status

Accepted (2026-12-23). Implements read-mostly civic APIs over Waves 1–8 fixtures.

## Decision

- Civic HTTP handlers live in `packages/civic-integrity/src/api` (no HTTP imports).
- Platform routes are registered from `services/api/src/civic-platform-routes.ts`.
- Every response uses `sunrey.civic.api_envelope.v1` with `envelopeDigest`, `asOfUtc`, `dataState`, and labels.
- Measures stay gated: simulation/sandbox only while `PUBLICATION_ENABLED` is false.
- Verifier traffic uses pseudonym-scoped rate limits; public JSON is I3-scanned.

## Consequences

- OpenAPI under `api/sunrey-civic-v1.openapi.yaml` is the contract source for SDK and conformance.
- Exit documentation: `docs/architecture/SKYREY_WAVE9_API_PLATFORM.md`.

## References

- ADR-0053 (CIP invariants I1–I7)
- ADR-0055 (privacy plane)
- ADR-0056 (measures, `PUBLICATION_ENABLED`)