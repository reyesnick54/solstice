# ReyBeam Wave 5 — documentation definition of done

Wave 5 closes engineering with the **documentation and regulatory-readiness
package** below. This wave does not activate live connectivity or change
`ENVIRONMENT` / `LIVE_*` defaults.

## Required artifacts

- [x] [`README.md`](./README.md) — documentation index
- [x] [`ENGINEERING_HANDBOOK.md`](./ENGINEERING_HANDBOOK.md) — purpose, domain,
  API, events, dependencies, security, compliance, failure modes, recovery,
  tests, open questions
- [x] [`GATEWAY_AND_OPERATIONS.md`](./GATEWAY_AND_OPERATIONS.md) — thin
  transport and service boundaries
- [x] [`PERSISTENCE.md`](./PERSISTENCE.md) — durable adapters and schema
- [x] [`regulatory-control-matrix.json`](./regulatory-control-matrix.json) and
  [`regulatory-control-matrix.md`](./regulatory-control-matrix.md) — ReyBeam
  money-movement controls
- [x] [ADR-0051](../architecture/adr/ADR-0051-reybeam-device-custody-pq-hsm-provider.md)
  — **open** secure-element / PQ / HSM provider decision
- [x] CI test `tools/architectural-linter/src/reybeam-wave5-documentation.test.ts`
  — docs exist, internal links resolve, matrix has no counsel-confirmed row,
  ADR records deferred provider choice

## Verification (repository)

```bash
npm run integrity:check
npm run lint:architecture
npm test
npm run typecheck
```

## Explicit non-goals (Wave 5 docs)

- Marking any capability `CONFIRMED_BY_COUNSEL`
- Selecting a production secure-element, HSM, or PQ signing vendor in ADR-0051
- Declaring ReyBeam live or adding network adapter files