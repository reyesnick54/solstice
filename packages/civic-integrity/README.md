# `@solstice/civic-integrity`

Canonical **Civic Integrity Protocol (CIP)** domain library (ADR-0053, Wave 0). SkyRey Coin issuance, native-asset registry entries, Exchange listing, and chain transfer live in their canonical owners (`packages/sunrey-chain`, `packages/sunrey-exchange`). This package holds **pure institutional verification domain logic only**.

## Purpose

Model verification work on **public institutional records**: claim structure, reproducible append-only history, verification-gate transitions, and institutional right-of-reply. Wave 0 exports types and pure functions only — no persistence, network, or monetary side effects.

## Layers (L1–L4)

| Layer | Role |
| --- | --- |
| **L1** | Institutional subject taxonomy and public-record claim ontology |
| **L2** | Verification proposals (AI may propose only; cannot change claim status) |
| **L3** | Verification gate rules (sole authority to change claim status) |
| **L4** | Append-only, date-reproducible event projections |

## Binding invariants (I1–I7)

- **I1** — No coin amount, emission, reward, fee, price, or listed instrument may be computed from or reference any civic score, measure, or lens output.
- **I2** — Subjects are public institutions (`PUBLIC_AUTHORITY`, `INSTITUTION`, `JURISDICTION`), never people.
- **I3** — Nothing may store or derive a link between a person's identity and their verification ballots or rewards.
- **I4** — No SunRey composite ranking of any country or institution.
- **I5** — AI only proposes; only the verification gate may change a claim's status.
- **I6** — Everything is append-only and reproducible as of any date.
- **I7** — Every subject has a right of reply processed by the same gate.

Regulatory-facing artifacts use `legalReviewState: RESEARCH_REQUIRED` until counsel review. Nothing in this package is `CONFIRMED_BY_COUNSEL`.

## Must never contain

- Chain state, ledger journals, Compliance Kernel, or Execution Authority
- SkyRey (or any) coin mint, transfer, emission, or Exchange trading logic
- Network, disk, or database access
- Member political opinion, vote, party, affiliation, or belief fields