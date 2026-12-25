# ADR-0058 — SkyRey threshold testimony vault (Wave 10)

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** PARTIAL (P10.1–P10.6 simulation; P10.7 DP release separate)  
**`legalReviewState`:** RESEARCH_REQUIRED  
**Depends on:** ADR-0053, ADR-0054 (Shamir row 6), ADR-0056 (board decisions)

## Context

Institutional partners may supply sealed testimony payloads for aggregate
statistical release under compulsion-resistant custody. Plaintext never anchors
on chain; only hash commitments anchor (L5). Coin, measure, and exchange paths
remain score-blind to testimony plaintext (CIP I1 extension).

## Decisions

1. **Feature flag:** `TESTIMONY_VAULT_ENABLED = false` on `main`. Simulation and
   tests use fixtures only; live activation requires capability
   `skyrey-testimony-vault` plus licence reference (ADR-0048).
2. **Plaintext surface:** Branded `TestimonyPlaintext` sealed only via
   `sealTestimonyPlaintext`. Partner fields: category code, ISO 3166-2 region,
   month bucket, opaque `witnessToken` — no identity, ballot, score, or money fields.
3. **Encryption:** AES-256-GCM with HMAC-SHA-256 key commitment (`packages/civic-integrity/src/testimony/crypto/envelope.ts`), patterns aligned with `packages/security` envelope ports.
4. **Custody:** Versioned custodian sets with jurisdictional labels; 3-of-5 Shamir
   over GF(2^8) with reduction polynomial `0x11B` per SLIP-0039
   (`packages/security/src/shamir/`).
5. **Aggregation:** Count vectors only; opened plaintext is consumed exclusively in
   `src/testimony/aggregation/`. Query approval reuses `BoardDecisionRecord` from
   measures store types (hash-pinned method digest).
6. **DP release:** Deferred to P10.7; this ADR does not activate differential privacy budgets.

## Threat model

See `docs/architecture/threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md`.

## Risks

Compelled disclosure of witness tokens, custodian collusion below threshold,
regulatory classification of stored material, and cross-domain re-identification
via sparse counts — all `RESEARCH_REQUIRED`.