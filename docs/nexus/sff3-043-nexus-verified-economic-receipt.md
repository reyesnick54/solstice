# SFF3-043 — NEXUS Verified Economic Receipt Protocol

**Reference:** `SFF3-043`  
**Owner:** `packages/sovereign-financial-fabric/src/nexus/verified-economic-receipt`  
**Environment:** simulation only

## Purpose

Verified Economic Receipts (VER) provide portable, cryptographically verifiable evidence of settlement and reconciliation state for commercial transactions carried over NEXUS. Receipts bind references across PEI, ActionIntent, Execution Authority digest, PRISM ESC, ATLAS ASC, and Evidence Vault commitments without exposing raw financial or commercial payloads.

VER is **not** Execution Authority, a ledger, or a settlement engine.

## Receipt truth

| Receipt classification | May represent verified completed payment? |
| --- | --- |
| REQUEST_ACKNOWLEDGEMENT | no |
| AUTHORIZATION_CONFIRMED | no |
| PAYMENT_SUBMITTED | no |
| SETTLEMENT_PENDING | no |
| PARTIALLY_SETTLED | partial only |
| SETTLEMENT_VERIFIED | yes (when settlement classification matches) |
| RECONCILED | yes |
| REFUNDED / DISPUTED / SUPERSEDED | lifecycle state only |

## Economic Evidence Correlation Graph

Deterministic versioned graph linking: economic communication → agreement → payment request → PEI → ActionIntent → execution authorization → reservation → ESC → execution → ASC → reconciliation → receipt.

## Verification modes

- **Online:** signature, issuer, commitments, optional ASC port, chain anchor when available.
- **Offline:** signature and commitments only; live settlement, revocation, and anchor recency explicitly limited.

## Integration spine

1. NEXUS economic message and invoice
2. PEI (SFF3-040)
3. Kernel ActionIntent and Execution Authority digest (reference only)
4. PRISM ESC and simulated execution
5. ATLAS ASC (commitment reference / external verifier port)
6. VER issuance, encrypted delivery, selective disclosure
7. Optional chain anchor (commitments only)

## API

Read-only simulation routes under `/api/v1/nexus/receipts/*` — verify, disclose, export, capabilities.

## Tests

- `packages/sovereign-financial-fabric/src/nexus/verified-economic-receipt/ver.test.ts`
- `tests/sff3-043-nexus-verified-economic-receipt.test.ts`
- `tools/architectural-linter/src/sff3-043-nexus-ver.constitution.test.ts`