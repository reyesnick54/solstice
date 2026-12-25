# ADR-0058: SkyRey Wave 10 — Threshold Testimony Vault (simulation)

**Status:** Accepted (simulation scaffolding)  
**Legal review state:** `RESEARCH_REQUIRED`  
**Date:** 2025-12-25  

## Context

Wave 10 adds a switched-off testimony plane under `packages/civic-integrity/src/testimony/`.
Firsthand accounts reach the protocol through licensed documentation partners; ciphertext
and Shamir-split data keys stay off public surfaces. Invariants I1–I3 and score-blindness
extend to this plane.

## Decision

1. **Owner:** `packages/civic-integrity/src/testimony/` only.
2. **Posture:** `TESTIMONY_VAULT_PLANE_ENABLED = false`; capability `skyrey-testimony-vault`
   remains `LICENSE_REQUIRED` and inactive.
3. **Public artefacts:** commitment digest, partner id, custodian-set id/version, month bucket.
4. **Crypto:** Reuse `packages/security` (AES-GCM, hybrid KEM, Shamir in later prompts).
5. **Linter:** P10.1 rules in `skyrey-constitution.ts` enforce testimony isolation.

## Consequences

- No new chain transaction family in P10.1; anchoring uses existing `EvidenceAnchor`.
- No coin, measure, or API surface changes in foundation prompts.