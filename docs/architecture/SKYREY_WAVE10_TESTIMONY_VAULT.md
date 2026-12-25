# SkyRey Wave 10 — Threshold Testimony Vault (simulation only)

**Status:** IMPLEMENTED in simulation; **disabled** in SANDBOX, TESTNET, STAGING, and PRODUCTION.  
**Capability:** `skyrey-testimony-vault` (`LICENSE_REQUIRED`, no licence reference in repo).  
**Legal:** `RESEARCH_REQUIRED` — not `CONFIRMED_BY_COUNSEL`.

## What was built

- `packages/civic-integrity/src/testimony/` — score-blind, money-blind testimony protocol logic (partner registration, sealed intake, custodian sets, anchoring digests only, ceremony/rotation/decryption **requests**, k-thresholded aggregate **digests**, release/withdraw/hold/retention/export) with `assertTestimonyVaultUsable` on every entry point.
- `packages/security/src/shamir-gf256.ts`, `shamir-proactive.ts`, `aes-gcm-aad-commit.ts`, `merkle-rfc9162.ts` — cited cryptographic primitives with unit tests.
- CI posture: `skyrey-testimony-vault` must remain `LICENSE_REQUIRED` (`scripts/check-deployment-posture.py`).
- P10.1 linter rules in `tools/architectural-linter/src/skyrey-constitution.ts`.

## Pipeline (text diagram)

```
Human-rights documentation partner (simulation fixture)
  → seal plaintext locally (AES-256-GCM+AAD + key commitment; ML-KEM-768+X25519 envelope)
  → Shamir 3-of-5 on DEK across five custodian orgs (≥3 jurisdictions) [simulated]
  → public commitment digest + partner id + custodian-set id/version + month bucket only
  → EvidenceAnchor-style digest recorded via testimony anchor port (hash only)
  → optional DP k-threshold aggregate digest → verification gate decision digest → release digest
  → append-only testimony audit trail (metadata only)
```

Plaintext **never** appears in audit events, chain payloads, APIs, explorer routes, or logs.

## Threat model (adversary → control → test)

| Adversary | Control | Test |
| --- | --- | --- |
| Operator enables vault outside simulation | `assertTestimonyVaultUsable` | `packages/civic-integrity/tests/wave10-disabled-path.test.ts` |
| New entry point skips gate | TS AST architecture test | `packages/civic-integrity/tests/wave10-entrypoint-gate.test.ts` |
| Score/money coupling | P10.1 linter | `npm run lint:architecture` |
| Audit tampering | Digest-chained audit events | `packages/civic-integrity/tests/wave10-audit-trail.test.ts` |
| Live capability accidentally activatable | Posture check | `npm run check:posture` |
| Shamir/crypto regression | Known-answer / property tests | `packages/security/src/shamir-gf256.test.ts` |

## Parameters

| Parameter | Value | legalReviewState |
| --- | --- | --- |
| Shamir threshold | 3-of-5 | RESEARCH_REQUIRED |
| Custodian jurisdictions (min) | 3 | RESEARCH_REQUIRED |
| TESTIMONY_VAULT_ENABLED | `false` (const) | RESEARCH_REQUIRED |
| DP aggregate k-threshold | caller-supplied (simulation) | RESEARCH_REQUIRED |

## Residual risks

- Custodian MPC / secure-enclave runtime not implemented (simulation stubs only).
- Proactive renewal is cryptographic primitive only; no live custodian mesh.
- Merkle consistency proof bundle is minimal; production must complete RFC 9162 audit.
- Partner agreements and licence activation are procedural, not automatable in this wave.

## Activation checklist (outside repo)

1. Obtain `skyrey-testimony-vault` licence reference and set capability to active in deployment config (with `SUNREY_LIVE_AUTHORIZED_BY`).
2. Execute signed partner agreements; record agreement digests.
3. Contract five independent custodian organisations in at least three jurisdictions; run secure-enclave or MPC custodian runtime.
4. Complete cryptography audit and penetration test of partner seal + Shamir + envelope stack.
5. Counsel review → `CONFIRMED_BY_COUNSEL`; data-protection impact assessment.
6. Set runtime `TESTIMONY_VAULT_ENABLED` only after the above (not enabled in this repository state).

## Re-run Wave 10 tests

```bash
npm run test --workspace=@solstice/security -- --test src/shamir-gf256.test.ts
node --experimental-strip-types --disable-warning=ExperimentalWarning --test \
  packages/civic-integrity/tests/wave10-audit-trail.test.ts \
  packages/civic-integrity/tests/wave10-disabled-path.test.ts \
  packages/civic-integrity/tests/wave10-entrypoint-gate.test.ts
```