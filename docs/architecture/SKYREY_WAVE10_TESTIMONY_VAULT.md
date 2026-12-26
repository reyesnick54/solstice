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
| `TESTIMONY_VAULT_ENABLED` | `false` (compile-time const in `src/testimony/flags.ts`) |
| Live capability | `skyrey-testimony-vault` (`LICENSE_REQUIRED`) |
| Wave 10 rehearsal gate | `assertTestimonyVaultUsable`: `SIMULATION` + simulation fixture caller only |
| Compile-time posture helper | `gateTestimonyVaultSimulationPath` (`ENVIRONMENT === 'simulation'`) |

Production enablement needs a recorded licence reference for `skyrey-testimony-vault` and then automated capability activation (ADR-0059), after counsel and operational prerequisites — never by setting `TESTIMONY_VAULT_ENABLED` in source.

## Canonical owners

| Concern | Path |
| --- | --- |
| Protocol logic | `packages/civic-integrity/src/testimony/` |
| Crypto primitives | `packages/security` (Shamir GF(2^8), proactive renewal, AEAD-HMAC commitment, RFC 9162 Merkle) |
| Threat coverage | `docs/architecture/threat-models/skyrey-threat-register.json` |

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

## Threat model (T1–T10)

| ID | Adversary | Primary test file |
| --- | --- | --- |
| **T1** | SunRey compelled to disclose holdings | `wave10-threat-t1-sunrey-share-cap.test.ts` |
| **T2** | Single-jurisdiction compulsion | `wave10-threat-t2-jurisdiction-quorum.test.ts` |
| **T3** | Malicious insider | `wave10-threat-t3-insider.test.ts` |
| **T4** | Compromised partner post-submission | `wave10-threat-t4-compromised-partner.test.ts` |
| **T5** | Harvest-now-decrypt-later | `wave10-threat-t5-hndl.test.ts` |
| **T6** | Re-identification from aggregates | `wave10-threat-t6-reidentification.test.ts` |
| **T7** | Traffic / volume analysis | `wave10-threat-t7-traffic-analysis.test.ts` |
| **T8** | Forged or replayed package | `wave10-threat-t8-forged-package.test.ts` |
| **T9** | Bad custodian share | `wave10-threat-t9-bad-share.test.ts` |
| **T10** | Witness coercion | `wave10-threat-t10-coercion.test.ts` |

Full table: [SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md](./threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md).

## Invariants (CIP)

- **I1 / score-blind:** testimony code must not import measures, emission, reward, or SkyRey coin surfaces.
- **I2:** partners are organisations (`partnerId`), never natural-person subjects.
- **I3:** no link between civic identity and testimony custodian shares.

## Activation checklist (outside repo)

1. Obtain the `skyrey-testimony-vault` licence reference, record it in the registry, and deploy a release build that requests the capability (ADR-0059).
2. Execute signed partner agreements; record agreement digests.
3. Contract five independent custodian organisations in ≥3 jurisdictions; secure-enclave or MPC runtime.
4. Cryptography audit and penetration test.
5. Counsel review → `CONFIRMED_BY_COUNSEL`; data-protection impact assessment.

Engineering decision record: [ADR-0058](./adr/ADR-0058-skyrey-threshold-testimony-vault.md).  
Threat model: [SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md](./threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md).

Regulatory: `legalReviewState: RESEARCH_REQUIRED` throughout Wave 10.

## Re-run Wave 10 tests

```bash
npm run test --workspace=@solstice/security -- --test src/shamir-gf256.test.ts
node --experimental-strip-types --disable-warning=ExperimentalWarning --test \
  packages/civic-integrity/tests/wave10-foundation.test.ts \
  packages/civic-integrity/tests/wave10-intake.test.ts \
  packages/civic-integrity/tests/wave10-envelope.test.ts \
  packages/civic-integrity/tests/wave10-shamir.test.ts \
  packages/civic-integrity/tests/wave10-ceremony.test.ts \
  packages/civic-integrity/tests/wave10-compulsion.test.ts \
  packages/civic-integrity/tests/wave10-dp-release.test.ts \
  packages/civic-integrity/tests/wave10-retention.test.ts \
  packages/civic-integrity/tests/wave10-retention-log.test.ts \
  packages/civic-integrity/tests/wave10-audit-trail.test.ts \
  packages/civic-integrity/tests/wave10-disabled-path.test.ts \
  packages/civic-integrity/tests/wave10-entrypoint-gate.test.ts \
  packages/civic-integrity/tests/wave10-threat-t1-sunrey-share-cap.test.ts \
  packages/civic-integrity/tests/wave10-threat-t2-jurisdiction-quorum.test.ts \
  packages/civic-integrity/tests/wave10-threat-t3-insider.test.ts \
  packages/civic-integrity/tests/wave10-threat-t4-compromised-partner.test.ts \
  packages/civic-integrity/tests/wave10-threat-t5-hndl.test.ts \
  packages/civic-integrity/tests/wave10-threat-t6-reidentification.test.ts \
  packages/civic-integrity/tests/wave10-threat-t7-traffic-analysis.test.ts \
  packages/civic-integrity/tests/wave10-threat-t8-forged-package.test.ts \
  packages/civic-integrity/tests/wave10-threat-t9-bad-share.test.ts \
  packages/civic-integrity/tests/wave10-threat-t10-coercion.test.ts
```

Wave 11 closure: [SKYREY_COMPLETION_REPORT.md](./SKYREY_COMPLETION_REPORT.md).
