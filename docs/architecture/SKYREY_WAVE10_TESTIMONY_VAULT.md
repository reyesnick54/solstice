# SkyRey Wave 10 — Threshold Testimony Vault

**Legal review state:** `RESEARCH_REQUIRED`

Wave 10 builds the testimony vault **switched off**: simulated partners and custodians
only; live capability `skyrey-testimony-vault` stays `LICENSE_REQUIRED`.

## Prompt map

| Prompt | Deliverable |
| --- | --- |
| P10.1 | `src/testimony/` foundation, posture guards, P10.1 linter rules (this merge) |
| P10.2 | Partner intake + chain anchor commitments (`wave10-intake.test.ts`) |
| P10.3 | Partner-side encryption envelope + security AES-GCM-AAD + hybrid share wrap |
| P10.4+ | Shamir 3-of-5 custodians, aggregation, DP release, audit log |

## Invariants

- I1/I3: no scores, ballots, or identity links in testimony paths.
- Plaintext types are not importable outside `src/testimony/`.
- `openTestimony` is only callable from `src/testimony/aggregation/`.

See `packages/civic-integrity/src/testimony/README.md` and ADR-0058.