# CIP L3 — Verifier identity (Wave 6, PoBV)

Verifiers participate under **pseudonyms** and per-epoch **`epochPseudonym`** values (`psi_e`).
The protocol never stores the 32-byte client secret, and no verification record may carry
who a verifier is (CIP **I3**).

## Rules

1. **No identity beside ballots or rewards** — Registry entries, events, and types under
   `src/verification/` must not declare fields such as `account`, `user`, `email`, `phone`,
   `kyc`, `device`, `wallet`, `address`, or `name` on the same type as `pseudonym`, `ballot`,
   or `rating` fields. The SkyRey constitution linter enforces this (`cip-i3-verification-identity-field`).
2. **Server never persists the stable pseudonym** — Epoch registration verifies a signed
   credential and that `psi_e` matches `epochPseudonym(credential.pseudonym, epoch)`, then
   appends `epochPseudonym`, a one-way `recordPseudonym` (`H(record_pseudonym/v1, pseudonym)`),
   tier, conflicts, languages, and credential digest. `recordPseudonym` exists only so track
   records carry across epochs; it links a verifier's epochs to each other, never to a person,
   and never appears on a ballot, reveal or gate record.
3. **Pseudonym is not a SunRey identity** — No linkage to `packages/identity`, KYC, wallets,
   or settlement addresses except the existing WISE testnet mapping inside the settlement path
   (Wave 7 replaces this with blind vouchers).
4. **Credentials and pseudonyms** — Wave 6 `SIMULATION_ISSUER_LINKABLE` remains replayable.
   New testnet registrations use blind BBS (`registerBbs`, `bbs-registration.ts`): `psi_e` and the
   track-record pseudonym are derived per context from the same credential via BBS presentation proofs.
   `recordPseudonym` is sealed in `SealedTrackRecordStore` only (never anchored or emitted on events).
5. **Residual risk (P7.3)** — A person with credentials from two issuers has two unlinkable identities;
   per-issuer cap ι and issuer onboarding are the mitigation. Cross-issuer deduplication is out of scope.

## Bridging, track records, trusted core, collusion

Influence weights are **track-record Wilson lower bounds**, never coin balances (CIP **I1**).
Bridging fits partisan intercepts over trusted-core ratings; trusted-core fold-in updates the
global model. Collusion detection clusters pairwise correlated voters and applies γ (per-cluster)
and ι (per-issuer) influence caps before epoch sealing.