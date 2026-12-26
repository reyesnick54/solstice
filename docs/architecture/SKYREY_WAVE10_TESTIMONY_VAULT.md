# SkyRey Wave 10 — Threshold Testimony Vault (simulation only)

Wave 10 adds a **switched-off** testimony plane for firsthand human-rights documentation
reaching the Civic Integrity Protocol only through registered partners. SunRey stores
ciphertext and salted commitments; plaintext never transits operator systems.

**Status:** IMPLEMENTED in simulation; **disabled** in SANDBOX, TESTNET, STAGING, and PRODUCTION.  
**Capability:** `skyrey-testimony-vault` (`LICENSE_REQUIRED`, no licence reference in repo).  
**Legal:** `RESEARCH_REQUIRED` — not `CONFIRMED_BY_COUNSEL`.

## Posture

| Control | Value |
| --- | --- |
| `TESTIMONY_VAULT_ENABLED` | `false` (compile-time) |
| Live capability | `skyrey-testimony-vault` (`LICENSE_REQUIRED`) |
| Wave 10 rehearsal gate | `assertTestimonyVaultUsable`: `SIMULATION` + simulation fixture caller only |
| Compile-time posture helper | `gateTestimonyVaultSimulationPath` (`ENVIRONMENT === 'simulation'`) |

## Canonical owners

| Concern | Path |
| --- | --- |
| Protocol logic | `packages/civic-integrity/src/testimony/` |
| Crypto primitives | `packages/security` (Shamir GF(2^8), proactive renewal, AEAD-HMAC commitment, RFC 9162 Merkle) |
| Persistence (later prompts) | `packages/persistence` behind testimony ports |

## Pipeline (text diagram)

```
Human-rights documentation partner (simulation fixture)
  → seal plaintext locally (AES-256-GCM+AAD + key commitment; ML-KEM hybrid custodian shares)
  → Shamir 3-of-5 on DEK across five custodian orgs (≥3 jurisdictions) [simulated]
  → public commitment digest + partner id + custodian-set id/version + month bucket only
  → EvidenceAnchor-style digest (`intake-anchor`) hash only on chain
  → optional DP k-threshold aggregate digest → verification gate decision digest → release digest
  → append-only testimony audit trail (metadata only)
```

## Threat model (adversary → control → test)

| Adversary | Control | Test |
| --- | --- | --- |
| Operator enables vault outside simulation | `assertTestimonyVaultUsable` | `wave10-disabled-path.test.ts` |
| New entry point skips gate | TS AST architecture test | `wave10-entrypoint-gate.test.ts` |
| Score/money coupling | P10.1 linter | `npm run lint:architecture` |
| Audit tampering | Digest-chained audit events | `wave10-audit-trail.test.ts` |
| Live capability accidentally activatable | Posture check | `npm run check:posture` |
| Shamir/crypto regression | Property tests | `packages/security/src/shamir-gf256.test.ts` |

## Invariants (CIP)

- **I1 / score-blind:** testimony code must not import measures, emission, reward, or SkyRey coin surfaces.
- **I2:** partners are organisations (`partnerId`), never natural-person subjects.
- **I3:** no link between civic identity and testimony custodian shares.

## Activation checklist (outside repo)

1. Obtain `skyrey-testimony-vault` licence reference and set capability active (`SUNREY_LIVE_AUTHORIZED_BY`).
2. Execute signed partner agreements; record agreement digests.
3. Contract five independent custodian organisations in ≥3 jurisdictions; secure-enclave or MPC runtime.
4. Cryptography audit and penetration test.
5. Counsel review → `CONFIRMED_BY_COUNSEL`; data-protection impact assessment.
6. Set runtime `TESTIMONY_VAULT_ENABLED` only after the above.

Engineering decision record: [ADR-0058](./adr/ADR-0058-skyrey-threshold-testimony-vault.md).  
Threat model: [SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md](./threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md).

Regulatory: `legalReviewState: RESEARCH_REQUIRED` throughout Wave 10.

## Re-run Wave 10 tests

```bash
npm run test --workspace=@solstice/security -- --test src/shamir-gf256.test.ts
node --experimental-strip-types --disable-warning=ExperimentalWarning --test \
  packages/civic-integrity/tests/wave10-foundation.test.ts \
  packages/civic-integrity/tests/wave10-envelope.test.ts \
  packages/civic-integrity/tests/wave10-audit-trail.test.ts \
  packages/civic-integrity/tests/wave10-disabled-path.test.ts \
  packages/civic-integrity/tests/wave10-entrypoint-gate.test.ts
```

Wave 11 closure: [SKYREY_COMPLETION_REPORT.md](./SKYREY_COMPLETION_REPORT.md).
