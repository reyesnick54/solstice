# SFF3-012 — ATLAS Settlement Certificate (ASC)

The **Atlas Settlement Certificate** is the canonical ATLAS evidence object
for multi-domain settlement integrity. Implementation lives at
`packages/sunrey-chain/src/atlas/settlement-certificate` and extends the
existing Evidence Vault and SunRey Chain sandbox anchoring paths — it does
not create a parallel ledger, mint, or Execution Authority.

## Protocol

| Field | Value |
| --- | --- |
| Capability | `sunrey-atlas-settlement-certificate` |
| Schema | `atlas.settlement-certificate.v1` |
| Protocol label | `SFF3-012/1` |
| Environment | `simulation` only |

Certificates bind seven domain-separated commitments (economic instruction,
authorization, policy, financial reservation, execution evidence, settlement
finality, reconciliation outcome), Merkle-rooted evidence references, and an
issuer HMAC signature (`HMAC_SHA256_SIM_V1` / `_PQ_READY` agility slot).

## Lifecycle status (non-financial overlay)

`PROVISIONAL`, `PARTIALLY_SETTLED`, `FINALITY_VERIFIED`, `RECONCILED`,
`DISPUTED`, `SUPERSEDED`, `INVALIDATED`.

Lifecycle fields are sealed in the Evidence Vault and **do not mutate signed
settlement evidence**. Supersession and invalidation preserve historical
entries. `FINALITY_VERIFIED` cannot represent provisional or provider-only
finality.

## APIs (simulation)

- `requestAscCertificate` — issue signed certificate; optional Vault seal
- `getAscCertificateStatus` — retrieve by id
- `verifyDisclosedAscCertificate` — full verification stack
- `discloseAscCertificate` — purpose-bound selective disclosure
- `recordAscDispute` / `supersedeAscCertificate` / `invalidateAscCertificate`
- `getAscCertificateHistory` — per settlement instruction
- `exportAscMachineV1` — institutional machine verification export

## Privacy

Disclosure profiles: transaction participant, institutional counterparty,
internal compliance, auditor, regulator, external verification. Raw account
numbers, customer identity, and private balances are never published in
disclosure bundles.

## Dependencies

- SFF3-011 settlement instruction lifecycle:
  `packages/sunrey-chain/src/atlas/settlement-lifecycle`
- SFF3-008 institutional state commitments (Merkle + anchoring patterns)
- Canonical Evidence Vault: `packages/evidence`

## Tests

`tests/sff3-012-atlas-asc.test.ts` — acceptance vectors for tamper detection,
finality rules, disclosure policy, supersession, restart, and chain-anchor
rehearsal.