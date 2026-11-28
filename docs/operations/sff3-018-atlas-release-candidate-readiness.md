# SFF3-018 — ATLAS institutional infrastructure release candidate readiness

**Status:** Simulation release candidate — **not** ready for live regulated banking.

## Implemented code

- Multi-institution simulator (north, south, west) at `packages/sunrey-chain/src/atlas/simulator`
- Integrated orchestrator at `packages/sunrey-chain/src/atlas/release-candidate`
- Institution-facing API routes at `services/api/src/atlas-institutional-routes.ts`
- Developer SDK at `packages/sunrey-sdk/src/atlas-institutional`
- OpenAPI contract at `api/sunrey-atlas-institutional-v1.openapi.yaml`

## Integrated functionality

| Capability | Owner |
| --- | --- |
| Institutional Integration Gateway | `packages/sunrey-chain/src/atlas` |
| ISO 20022 messaging | `packages/payments/src/atlas` |
| Cryptographic Ledger Twin / EGSE | `packages/treasury/src/atlas` |
| Institutional state / evidence verification | `packages/sunrey-chain/src/atlas/institutional-state` |
| IMPC | `packages/kernel/src/policy/institutional-impc` |
| Settlement certificate (SFF protocol) | `packages/sff-shared-foundations` + release-candidate |
| Conditional settlement, reconciliation mesh, agent firewall | `packages/sunrey-chain/src/atlas/release-candidate` |
| Webhooks (simulation) | `packages/sunrey-chain/src/atlas/release-candidate/webhooks.ts` |

## Runtime-verified functionality

- End-to-end treasury cross-currency demonstration (`runAtlasE2eTreasuryDemonstration`)
- Settlement certificate issue and verify
- Provider outage and recovery scenario
- Persistence snapshot round-trip for simulator balances
- CI tests: `tests/sff3-018-atlas-release-candidate.test.ts`, `packages/sunrey-chain/src/atlas/release-candidate/release-candidate.test.ts`

## Simulation-only functionality

All institution connectivity, payment providers, and webhook endpoints use `simulation.invalid` fixtures. No live bank rails.

## External partner dependencies

- Qualified institutional API endpoints and mTLS material
- Production webhook delivery infrastructure
- Live FX and settlement rail certifications

## Security audit requirements

Independent penetration test and institutional integration review are **not** claimed by this repository state.

## Regulatory approval dependencies

Corridor activation, counsel-confirmed policies, and production operating scope remain outside engineering control.

## Unresolved engineering gaps

- Holds / available-funds PostgreSQL durability (see ATLAS gap analysis)
- Exchange–ledger DVP hardening (work packages SFF3-WP-004/005)
- Full Helios treasury intelligence productization beyond read ports

## Qualification command

```bash
npm test
```

Review internal readiness JSON via `GET /internal/v1/atlas/release-candidate/readiness` on the platform API (internal surface).