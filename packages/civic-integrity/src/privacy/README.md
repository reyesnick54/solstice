# CIP privacy plane (Wave 7)

Cross-cutting layer **X**: blind BBS verifier credentials, short validity and renewal,
blind SkyRey vouchers, pseudonymous sanctions, and issuer emergency revocation without
deanonymising handles.

## Revocation (P7.7)

- **No revocation handles** — nothing in durable storage lets an issuer or SunRey test whether a
  `recordPseudonym` belongs to one of their holders.
- **Lapse** — credentials last at most four UTC weeks (`CIP_CREDENTIAL_MAX_VALIDITY_WEEKS`).
  A revoked person is refused **renewal**; the credential expires at `validUntilWeek`.
- **Issuer emergency** — two approvers remove the issuer key from the registry; registrations
  fail from the next epoch onward (`issuerAcceptsEpoch`).
- **Sanctions** — gate or review queue effects are stored against `recordPseudonym` only
  (for example assignment exclusion); the issuer is never consulted.

## Tiers vs levels

- **BASIC / ESTABLISHED** — issuer personhood tier, disclosed in the presentation, gates assignment.
- **L0–L3** — track-record verifier levels only (Wave 6); unrelated to credential tier.

## Privacy parties (this module)

| Party | Can learn | Cannot learn |
| --- | --- | --- |
| Credential issuer | `proverCommitmentHex`, tier, validity weeks | Holder `recordPseudonym`, ballots, rewards, sanction reasons |
| SunRey operator | Registrations, sanctions on `recordPseudonym`, voucher serial digests | Natural identity ↔ pseudonym |
| Chain observer | Settlement digests, spent voucher serial digests | Verifier identity linkage |

`legalReviewState: RESEARCH_REQUIRED`.