# SkyRey Wave 10 — Threshold Testimony Vault (foundation)

Wave 10 adds a **switched-off** testimony plane for firsthand human-rights documentation
reaching the Civic Integrity Protocol only through registered partners. SunRey stores
ciphertext and salted commitments; plaintext never transits operator systems.

## Posture

| Control | Value |
| --- | --- |
| `TESTIMONY_VAULT_ENABLED` | `false` (compile-time) |
| Live capability | `skyrey-testimony-vault` (`LICENSE_REQUIRED`) |
| Wave 10 rehearsal gate | `ENVIRONMENT === 'simulation'` **and** vault flag `false` |

## Canonical owners

| Concern | Path |
| --- | --- |
| Protocol logic | `packages/civic-integrity/src/testimony/` |
| Crypto primitives | `packages/security` (Shamir GF(2^8), proactive renewal, AEAD-HMAC commitment, RFC 9162 Merkle) |
| Persistence (later prompts) | `packages/persistence` behind testimony ports |

## Invariants (carried from CIP)

- **I1 / score-blind:** testimony code must not import measures, emission, reward, or SkyRey coin surfaces.
- **I2:** partners are organisations (`partnerId`), never natural-person subjects.
- **I3:** no link between civic identity and testimony custodian shares.

Foundation tests: `packages/civic-integrity/tests/wave10-foundation.test.ts`.

Engineering decision record: [ADR-0058](./adr/ADR-0058-skyrey-threshold-testimony-vault.md).  
Threat model: [SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md](./threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md).

Regulatory: `legalReviewState: RESEARCH_REQUIRED` throughout Wave 10.