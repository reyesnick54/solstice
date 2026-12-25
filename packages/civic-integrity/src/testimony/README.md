# Threshold Testimony Vault (`src/testimony`)

Wave 10 brings firsthand testimony into the Civic Integrity Protocol **only** as
partner-encrypted, Shamir-split, hash-anchored evidence. SunRey never operates
witness intake; the vault ships **disabled** in simulation.

## Switch

`TESTIMONY_VAULT_ENABLED` is `false` as const in `./types.ts` (same pattern as
`PUBLICATION_ENABLED` in `../measures/board/types.ts`). It is not read from the
environment and is not a `LIVE_*` flag.

Live activation uses capability `skyrey-testimony-vault` (`LICENSE_REQUIRED`).
See [ADR-0058](../../../../docs/architecture/adr/ADR-0058-skyrey-threshold-testimony-vault.md).

## Pipeline (later prompts)

1. **P10.2** — Hash-only `EvidenceAnchor` intake  
2. **P10.3** — Partner-side encryption  
3. **P10.4** — 3-of-5 Shamir custody across custodians  
4. **P10.5** — Custodian ceremony and proactive share rotation  
5. **P10.6** — Custodian-quorum aggregation (**sole** consumer of `TestimonyPlaintext`)  
6. **P10.7** — DP k-threshold release through the verification gate  

Production aggregation requires custodian-held secure enclaves or MPC (Wave 11).

## Score and money blindness

This tree must not import measures, emission, reward, civic API handlers, models,
vouchers, fees, or Exchange code. Enforced by `p10-testimony-*` rules in
`tools/architectural-linter/src/skyrey-constitution.ts`.