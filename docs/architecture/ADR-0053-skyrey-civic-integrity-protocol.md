# ADR-0053 — SkyRey Coin and Civic Integrity Protocol (CIP)

**Status:** Accepted (Wave 0 — governance and contracts only)

SkyRey Coin is SunRey Chain's third protocol-native coin. Units are earned for
verification work on public institutional records under the Civic Integrity
Protocol (CIP). SkyRey trades on the canonical SunRey Exchange like other
native coins. Wave 0 adds governance, contracts, and CI enforcement only: no
chain issuance, transfers, listings, or live connectors.

## Canonical owners

| Concern | Owner |
| --- | --- |
| Protocol-native asset metadata and registry extension | `packages/sunrey-chain` (`native-assets`, economics) |
| Civic verification domain | `packages/civic-integrity` |
| Trading and listings | `packages/sunrey-exchange` |

Do not create a second chain, ledger, Kernel, Exchange, mint, oracle consensus
engine, Evidence Vault, or compliance plane.

## CIP invariants (CI-enforced)

1. **I1 score-blindness** — No coin amount, emission, reward, fee, price, or
   listed instrument may reference civic measures, lenses, or scores.
2. **I2 institutions only** — Subjects are `PUBLIC_AUTHORITY`, `INSTITUTION`,
   or `JURISDICTION`. No political opinion or affiliation fields.
3. **I3 unlinkability** — No joint storage of SunRey identity and ballot or
   reward references.
4. **I4** — No SunRey composite ranking of countries or institutions (future
   waves).
5. **I5 gate isolation** — Only `src/gate/` may construct gate decisions; AI
   and claim-engine code propose only.
6. **I6** — Append-only, reproducible history (future waves).
7. **I7** — Right of reply through the same gate (future waves).

## Native asset cardinality

There is **no** protocol limit on the number of native assets or Exchange
currencies. The set comes from the native-asset registry; listings come from
listing governance. CI rejects reintroduced asset-count caps.

## Reserved forbidden workspace roots

The following paths must not exist. Extend `packages/civic-integrity` and
`packages/sunrey-chain` instead.

- `packages/skyrey-coin`
- `packages/skyrey-mint`
- `packages/skyrey-ledger`
- `packages/civic-integrity-v2`
- `packages/civic-score`
- `packages/civic-ranking`
- `packages/civic-oracle`
- `packages/cip-ledger`
- `packages/civic-ledger`
- `packages/institutional-score`
- `packages/skyrey-exchange-coin`
- `packages/civic-mint`

## Live posture

SkyRey mainnet issuance and real-money SkyRey trading capabilities remain
`LICENSE_REQUIRED` and inactive until counsel-reviewed activation. Do not flip
`ENVIRONMENT` or `LIVE_*` flags in `flags.ts`.