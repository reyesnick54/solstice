# SFF3-018 — ATLAS institutional integration guide (simulation release candidate)

This guide describes how simulated institutions integrate with SunRey ATLAS in the sandbox. It does **not** authorize live regulated banking.

## Required institution information

- Legal entity identifier and jurisdiction
- Supported currencies (USD, EUR, GBP in the default simulator)
- Permitted financial capabilities manifest
- Credential references (never plaintext secrets in configuration)
- Settlement configuration (mode and lag)
- Treasury agent registrations and mandate references

## Authentication

Institution API calls use:

- `Authorization: Bearer atlas-sim:<institutionId>:simulation-only`
- `X-Atlas-Institution-Id: <institutionId>`

Tokens are sandbox fixtures only. Production requires external partner onboarding and security qualification.

## Integration patterns

| Pattern | Surface |
| --- | --- |
| Capability discovery | `GET /api/v1/atlas/capabilities` |
| Account state reads | `GET /api/v1/atlas/institutions/{id}/accounts/{accountId}/balance` |
| Settlement status | `GET /api/v1/atlas/institutions/{id}/settlements/{settlementId}` |
| Certificate verification | `POST /api/v1/atlas/institutions/{id}/settlements/certificates/verify` |
| Operational metrics | `GET /api/v1/atlas/metrics` |
| Operator onboarding | `POST /internal/v1/atlas/institutions` (internal only) |

## Financial state synchronization

Institutions remain authoritative. ATLAS reads balances through the Institutional Integration Gateway and binds evidence through the Cryptographic Ledger Twin and EGSE. SunRey does not store institution balances as canonical ledger truth.

## Policy configuration

Institutional Monetary Policy Compiler (IMPC) manifests are evaluated in simulation through `packages/kernel/src/policy/institutional-impc`. Policy activation does not issue Execution Authority to ATLAS adapters.

## Agent authorization

Treasury agents pass through the AI Agent Financial Firewall (mandate limits, tenant match). Agent-originated flows still require human consideration paths; agents do not receive canonical Execution Authority from ATLAS.

## Settlement initiation

Cross-currency treasury flows use the release-candidate orchestrator:

1. Agent firewall and mandate check
2. Authenticated balance read
3. IMPC policy evaluation
4. EGSE spendability assessment
5. Conditional settlement option comparison
6. Simulated provider execution
7. Reconciliation mesh report
8. Settlement certificate issuance

## Reconciliation

Use reconciliation mesh reports generated during settlement. Unresolved discrepancies increment operational metrics.

## Error handling

Fail closed on tenant isolation violations, unverified financial state, policy blocks, and provider outages. Use idempotency keys for mutating settlement verification calls.

## Security requirements

- Tenant isolation per institution
- Webhook HMAC signatures and replay nonces
- No plaintext institution credentials in API payloads
- `ATLAS_LIVE_CONNECTIVITY_ENABLED` and `ATLAS_PRODUCTION_ACTIVE` remain `false`

## Production qualification dependencies

See [`sff3-018-atlas-release-candidate-readiness.md`](./sff3-018-atlas-release-candidate-readiness.md). Live banking requires external institutional, legal, operational, and security approvals not satisfied by this release candidate.