# SFF3-049 — ATLAS-PRISM unified institutional integration (simulation)

## Scope

Qualifies ATLAS institutional banking (SFF3-005–018) and PRISM financial rails (SFF3-019–033) as one governed simulation infrastructure. NEXUS work through SFF3-040 is in the audit scope; SFF3-041–048 are marked **not declared** on `main`.

## Runtime owner

`packages/payments/src/atlas-prism-institutional-release-candidate`

## Platform API (sandbox)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/v1/institutional/integration/capabilities` | Integration RC capability metadata |
| GET | `/api/v1/institutional/integration/truth-audit` | Merge audit for ATLAS / PRISM / NEXUS |
| GET | `/api/v1/institutional/integration/readiness` | RC readiness report |
| GET | `/api/v1/institutional/integration/report` | Technical integration report |
| POST | `/api/v1/institutional/integration/qualification/e2e` | Demonstrations A–D |

## Qualification tests

```bash
node --experimental-strip-types --disable-warning=ExperimentalWarning \
  --test --test-reporter=spec tests/sff3-049-atlas-prism-integration.test.ts
```

## Production activation

Not authorized. `LIVE_*` flags remain false; regulated connectivity stays on Chunk 152 provider candidates only.