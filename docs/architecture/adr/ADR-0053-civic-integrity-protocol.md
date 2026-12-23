# ADR-0053 — Civic Integrity Protocol (CIP) and SkyRey Coin

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** NOT_IMPLEMENTED  
**Production activation:** NOT_ALLOWED  
**Affected subsystem:** Civic verification domain, protocol-native `SKYREY_COIN`, Exchange listing surface  
**Depends on:** ADR-0026, ADR-0031, ADR-0032, ADR-0048, ADR-0009, ADR-0024; [`chunk-41-dual-native-assets.md`](../chunk-41-dual-native-assets.md); [`WAVE6_PSEUDONYMOUS_IDENTITY_AND_SYBIL_RESISTANCE.md`](../WAVE6_PSEUDONYMOUS_IDENTITY_AND_SYBIL_RESISTANCE.md)  
**Wave:** 0 (governance, contracts, scaffolding only — this ADR records placement; it does not register chain state, emit, transfer, list, trade, or add live connectors)

## Context

SunRey Chain already hosts two protocol-native fungible assets (`SUNREY_COIN`,
`MOONREY_COIN`) under the canonical native-asset registry
(`packages/sunrey-chain/rust/crates/native-assets`, Chunk 41). The registry
model is open-ended at the product layer: Chunk 41 documents registered assets
in a table but does not cap how many native assets the protocol may admit
(`docs/architecture/chunk-41-dual-native-assets.md`). Exchange instruments are
governed by listing governance, not by a fixed currency count
(`packages/sunrey-exchange`).

The **Civic Integrity Protocol (CIP)** is a layered system for admitting public
institutional sources, building an append-only civic evidence graph, proposing
and independently verifying claims about institutional conduct, publishing
domain-level measures (never person-level scores), anchoring commitments on
SunRey Chain, serving read models with explicit data versus network state, and
issuing **SkyRey Coin** (`SKYREY_COIN`) for verified verification work. SkyRey
is the **third protocol-native coin**; it trades on the canonical Exchange like
other native coins when listing governance permits simulation or later regulated
listings.

CIP must not become a second chain, ledger, Kernel, Exchange core, oracle
consensus engine, Evidence Vault, mint outside Chunk 71 economics, or compliance
plane. Civic measures must not drive coin amounts (invariant I1). Subjects are
public institutions only (I2). Verifier privacy is mandatory (I3).

This ADR follows productization **P0.1** naming and authority discipline. It is
the placement decision **P0.5** must implement without guessing.

## Decision

### 1. Asset identity

| Field | SkyRey Coin |
| --- | --- |
| `asset_id` | `SKYREY_COIN` |
| Display name | SkyRey Coin |
| Asset class | `FUNGIBLE_NATIVE_ASSET` |
| Precision | 6 (same scaling convention as SunRey/MoonRey native assets) |
| Maximum quantity | `10^38 - 1` scaled units (Chunk 41 invariant) |
| Public ticker | `NOT_ASSIGNED` |
| Wave 0 chain status | **Not registered** in `NativeAssetRegistry` (no genesis/state change) |

SkyRey issuance economics use **WISE** (Work Integrity Scaled Emission): emission
settlements are authorized only from deterministic verification-gate outcomes and
governance-bounded parameters (§8). WISE is not a yield, APY, APR, or
percentage-return field.

**Authority map reliance (native coin plane):**

| Authority map `id` | Owner | Authoritative path |
| --- | --- | --- |
| `native-asset-supply` | `packages/sunrey-chain` | `packages/sunrey-chain/src/economics/supply.ts` |
| `asset-supply-book` | `packages/sunrey-chain` | `packages/sunrey-chain/src/economics/supply.ts` |
| `monetary-issuance` | `packages/sunrey-chain` | `packages/sunrey-chain/src/economics/constitution.ts` |
| `sunrey-chain-consensus` | `packages/sunrey-chain` | `packages/sunrey-chain/rust/crates/consensus` |

**Domain map reliance (application versus protocol):** `SUNREY_COIN` application
journals remain on `packages/sunrey-coin` / Ledger (ADR-0031). `SKYREY_COIN` is
protocol-native only in this design, like `MOONREY_COIN` at
`docs/productization/sunrey-authority-map.json` domain `MOONREY_COIN`.

**No asset-count cap:** Later implementation must take the tradable and
protocol-native asset sets from registries and listing stores. Forbidden:
hard-coded “exactly three natives” tests, enums that cannot extend, or Exchange
logic that assumes only SunRey and MoonRey. Today’s Rust `NativeAssetId` enum
lists two variants for development (`packages/sunrey-chain/rust/crates/native-assets/src/registry.rs`);
adding `SKYREY_COIN` is a later mechanical change that must preserve registry
extensibility and must not introduce a maximum asset count.

### 2. Layer model and boundary rules

Layers are logical; physical code respects the placement table (§4). Data flows
downstream; only L3 changes civic claim status.

| Layer | Name | Responsibility | Mutates claim status? |
| --- | --- | --- | --- |
| **L0** | Sources | Admit sources only after authority, lawful-reuse, licence, quality, and security review; revision-proof version chains | No |
| **L1** | Civic Evidence Graph | Bitemporal `valid_time` / `knowable_at` / `recorded_at`; append-only; subjects limited to I2 | No |
| **L2** | Claim Engine | AI **proposals** with byte-exact source spans and calibrated abstention | No |
| **L3** | Verification gate (PoBV) | Proof-of-Bridged-Verification: blind assignment, nullified commit–reveal ballots, deterministic fixed-point bridging anchored on a trusted verifier core, correlated-surprise collusion caps; conditions **C1–C6** | **Yes (only layer)** |
| **L4** | Measures | Commitment–Conduct Gap with intervals and plural published lenses; **domain-level only** | No |
| **L5** | Anchoring | Hashes, roots, identifiers on chain; validators never fetch external data | No (chain records commitments only) |
| **L6** | Serving | Every response carries **data state** and **network state** separately | No |
| **L7** | Coin | `SKYREY_COIN`, WISE emission, settlement roots, reversals, burns | No civic status (settles gate outcomes) |
| **L8** | Markets | Listings, custody, clearing, surveillance for SkyRey instruments | No |

**Cross-cutting planes**

| Plane | Responsibility | Default posture |
| --- | --- | --- |
| **Privacy** | BBS+ credentials, nullifiers, blind vouchers; separation of verifier pseudonym from ballots/rewards (I3) | Designed in Wave 0+; cryptography via `packages/security` (ADR-0009, ADR-0024) |
| **Testimony** | Optional attestations / whistleblower intake | **Built switched off**; no Wave 0 routes |

**L0 boundary:** No L1+ record without an admitted source artefact reference.
Admission is a governance event, not an AI judgment.

**L2 boundary:** AI runtime (`authority map id: ai-runtime`, owner
`packages/ai-runtime`) may call CIP proposal ports only. Proposals are
`CivicClaimProposal` values, not verified claims.

**L3 boundary:** PoBV is the sole status transition authority inside CIP. Kernel
(`authority map id: kernel`) may gate **whether** settlement or listing actions
may execute in the wider platform; it does not replace PoBV for civic claim
truth. PoBV never reads civic lens outputs to decide ballots (I1).

**L5 boundary:** Chain stores commitments per ADR-0032; Evidence Vault remains
authoritative for sensitive payloads (`authority map id: evidence-vault` →
`packages/evidence`).

**L7 boundary:** Issuance and transfers of `SKYREY_COIN` use native-asset handlers
in `packages/sunrey-chain` (Rust `native-assets` + TypeScript economics). Amounts
are integers only. Emission batches reference deterministic settlement roots from
L3/L7 glue, not measure values.

**L8 boundary:** Exchange (`authority map id: exchange`) and Custody
(`authority map id: custody`) extend existing owners. Market surveillance extends
`packages/market-surveillance` (manifest capability; not a second compliance
engine).

### 3. Proof-of-Bridged-Verification (L3)

PoBV is the verification gate implementation. Required properties:

1. **Blind assignment** — verifiers receive work bundles without civic lens scores
   or institution rankings (I1, I4).
2. **Nullified commit–reveal ballots** — commit and reveal phases use domain-separated
   commitments; nullifiers prevent double-voting without storing revealed identity
   beside rewards (I3).
3. **Deterministic fixed-point bridging** — aggregate ballot signal maps to accept /
   reject / abstain outcomes with `Q32.32` or integer-scaled math only; no floating
   point and no `Math.random` in gate paths.
4. **Trusted verifier core** — bridging anchors on a governance-defined trusted core;
   acceptance uses Wilson lower bound against `trusted_core_threshold` (§8).
5. **Correlated-surprise collusion caps** — detected correlation reduces weight
   deterministically; parameters are governance-bounded (§8).

**Epoch verification beacon (assignment randomness).** Each verification epoch
derives a public beacon digest from the epoch id, the finalized block id at
`epoch_start_height − L` (default lookback `L = 64` blocks), and the previous
epoch beacon (`beacon_0` is 64 zero digits). Blind assignment ranks are a
deterministic function of that beacon and registered `psi_e` values.

| Topic | Posture |
| --- | --- |
| Residual risk | A block proposer can withhold one block to bias which finalized hash anchors `h_e` at the lookback boundary |
| Mitigations | Lookback depth `L`, beacon chaining across epochs, public replay of assignment roots |
| Future options | VRF-based beacon or an external unbiased randomness beacon (not implemented in simulation) |
| `legalReviewState` | `RESEARCH_REQUIRED` — not counsel advice on production beacon sourcing |

**Gate acceptance conditions (C1–C6)** — all must hold for a claim transition to
`VERIFIED` (names are stable contracts for later code):

| Id | Condition |
| --- | --- |
| **C1** | Source artefact for the claim was admitted at L0 for the cited revision |
| **C2** | Claim subject type ∈ `{PUBLIC_AUTHORITY, INSTITUTION, JURISDICTION}` (I2) |
| **C3** | Ballot quorum ≥ governance `quorum` after nullifier deduplication |
| **C4** | Bridged vote meets `theta` and trusted-core Wilson bound ≥ `trusted_core_threshold` |
| **C5** | Challenge window `challenge_window_days` elapsed without successful challenge |
| **C6** | No storage or derivation links a natural person's identity to ballots or reward splits for this work package (I3) |

**Right of reply (I7):** Institutions receive reply records processed by the **same
gate** as original claims, with identical PoBV rules and challenge windows.

### 4. Component placement (canonical owners)

The production architecture freeze requires extending canonical owners
(`docs/productization/SUNREY_PRODUCTION_ARCHITECTURE_FREEZE.md` §1–2). A new
domain-only library is **allowed** when it does not duplicate a protected system
(the `packages/reybeam` and `packages/human-economic-contribution` admissions set
the precedent).

#### 4.1 Preferred: `packages/civic-integrity` (L1–L4 + privacy plane logic)

| Concern | Path (planned) |
| --- | --- |
| L0 source admission contracts | `packages/civic-integrity/src/sources/` |
| L1 civic evidence graph | `packages/civic-integrity/src/graph/` |
| L2 claim proposals | `packages/civic-integrity/src/claims/` |
| L3 verification gate / PoBV | `packages/civic-integrity/src/gate/` |
| L4 measures (Commitment–Conduct Gap) | `packages/civic-integrity/src/measures/` |
| Privacy plane (BBS+ interfaces, nullifiers, blind vouchers) | `packages/civic-integrity/src/privacy/` |
| Testimony plane (switched off) | `packages/civic-integrity/src/testimony/` (feature flag `false`) |

**Admission template (mirror `packages/human-economic-contribution`):**

- Manifest package entry pattern:
  `docs/architecture/manifest.json` lines 1401–1417 (`kind: package`,
  `financialStateMutation: false`, `executionAuthorityRequired: false`,
  `kernelAuthorizationRequired: false`, domain-only dependencies).
- Capability pattern:
  `docs/architecture/manifest.json` `sunrey-human-economic-contributions`
  (lines 5496–5527): `canonicalOwner`, `forbiddenAliases`, no mint.
- Authority map: new rows in a later manifest/authority-map PR; until then this
  ADR is authoritative for owner = `packages/civic-integrity` for L1–L4.

**Allowed dependencies (planned):** `packages/domain`, `packages/config`,
`packages/security` (crypto ports only), optionally
`packages/economic-asset-registry` for cross-domain evidence metadata — **not**
`services/*`, `packages/platform`, `packages/kernel`, `packages/ledger`,
`packages/sunrey-chain` (chain coupling stays at L5/L7 adapters).

#### 4.2 `packages/sunrey-chain` extensions (L5, L7)

| Concern | Path (planned) |
| --- | --- |
| L5 civic anchor payloads (hashes/roots only) | `packages/sunrey-chain/src/civic/` (TypeScript) + Rust anchor record types beside existing evidence anchoring |
| L7 `SKYREY_COIN` registry entry, WISE settlement roots, reversal/burn records | `packages/sunrey-chain/rust/crates/native-assets`, `packages/sunrey-chain/src/economics/` |
| Live posture | Capabilities `skyrey-mainnet-issuance`, `skyrey-exchange-trading` (names TBD in live registry) remain `LICENSE_REQUIRED` and inactive per ADR-0048 |

Rely on authority map ids: `native-asset-supply`, `asset-supply-book`,
`monetary-issuance`, `sunrey-chain-consensus`.

**Do not** create `packages/skyrey-chain` or a second native-assets crate.

#### 4.3 `packages/sunrey-exchange` + custody (L8)

| Concern | Owner |
| --- | --- |
| Instrument listings, matching, clearing interfaces | `packages/sunrey-exchange` (`authority map id: exchange`) |
| Custody of SkyRey balances | `packages/custody` (`authority map id: custody`) |
| Surveillance alerts / cases | `packages/market-surveillance` |

Listings come from listing governance (`SIMULATION_LISTED` in simulation); no
Wave 0 listing.

#### 4.4 Serving (L6)

| Concern | Owner |
| --- | --- |
| Explorer projections | `packages/sunrey-explorer` (manifest `sunrey-explorer`) |
| Public SDK types | `packages/sunrey-sdk` |
| HTTP API | `services/api` (authority map domain `PLATFORM_API`) |

Responses must include parallel `dataState` and `networkState` envelopes in later
API design.

#### 4.5 Verifier identity (sybil resistance, I3)

Reuse **patterns** from
[`WAVE6_PSEUDONYMOUS_IDENTITY_AND_SYBIL_RESISTANCE.md`](../WAVE6_PSEUDONYMOUS_IDENTITY_AND_SYBIL_RESISTANCE.md)
(commitments, assurance classes, controller links) but **not** the Human Economic
Identity registry as the ballot identity:

- Legal/KYC plane remains `packages/identity` (`authority map id: identity`).
- CIP verifier pseudonyms and uniqueness live under
  `packages/civic-integrity/src/identity/` with **no** join keys to
  `packages/human-economic-contribution` ballot or reward tables (I3).
- Wave 6 `heaid_` / `subj_` linkage is for human **economic contribution**,
  not civic verification rewards.

Cryptography: use `packages/security` `KeyProvider` / `CryptoSuite` (ADR-0009,
ADR-0024). BBS+ selective disclosure remains **interface-first** per
`docs/architecture/WAVE7_PRIVACY_PRESERVING_DATA_ACCESS.md` until a dedicated
profile ADR is accepted; do not invent ad-hoc cryptography in CIP.

### 5. Reserved and forbidden package names

Do **not** create parallel owners (extend canonical paths only):

- `packages/skyrey-chain`
- `packages/skyrey-coin`
- `packages/civic-ledger`
- `packages/civic-oracle`
- `packages/civic-exchange`
- `packages/skyrey-exchange`
- `packages/civic-kernel`
- `packages/civic-mint`
- `packages/civic-compliance`
- `packages/civic-integrity-v2`
- `packages/civic-integrity-registry` (use `packages/civic-integrity` + manifest capability id)

### 6. CIP invariants I1–I7 and enforcement mechanisms

Later waves implement enforcement; Wave 0 commits to these mechanisms:

| Invariant | Rule | Enforcement (types / linter / tests) |
| --- | --- | --- |
| **I1** | No coin amount, emission, reward, fee, price, or listed instrument may be computed from or reference any civic score, measure, or lens output | **Types:** `SkyReyEmissionAuthorization` and Exchange listing types must not include measure/lens fields; emission inputs are gate settlement root hashes only. **Linter:** `tools/architectural-linter` rule `cip-no-measure-to-money` banning imports from `packages/civic-integrity/src/measures` in `packages/sunrey-chain` economics, `packages/sunrey-exchange`, and `packages/custody`. **Tests:** `tests/cip-invariant-i1-no-measure-to-money.test.ts` fixture graph proving emission ignores lens outputs. |
| **I2** | Subjects are public institutions (`PUBLIC_AUTHORITY`, `INSTITUTION`, `JURISDICTION`), never people | **Types:** `CivicSubjectKind` enum; `NaturalPerson` forbidden at type level in `packages/civic-integrity`. **Linter:** reject `PERSON` / `NATURAL_PERSON` subject strings in civic graph paths. **Tests:** schema rejection tests for person subjects. |
| **I3** | No link between a person's identity and their verification ballots or rewards | **Types:** separate `VerifierPseudonymRef` vs `LegalIdentityRef`; no shared primary key; rewards keyed by nullifier/session secret. **Linter:** forbid imports of `packages/identity` KYC stores from `packages/civic-integrity/src/gate`. **Tests:** persistence adapter tests assert no join columns; privacy-plane negative tests. |
| **I4** | No SunRey composite ranking of any country or institution | **Types:** measures expose intervals and plural lenses only; no `rank`, `score`, or `index` fields on API DTOs. **Linter:** ban field names `civicScore`, `integrityRank`, `countryRank` in CIP and explorer civic routes. **Tests:** snapshot tests on measure outputs. |
| **I5** | AI only proposes; only the verification gate changes claim status | **Types:** `CivicClaimStatus` transitions require `PoBVDecision` witness; proposals cannot carry terminal status. **Linter:** `ai-runtime` and `packages/civic-integrity/src/claims` may not import gate mutators. **Tests:** property test that L2 code paths never call status transition API. |
| **I6** | Everything append-only and reproducible as-of any date | **Types:** bitemporal keys on L1; no `UPDATE`/`DELETE` APIs in domain ports. **Tests:** replay tests rebuild graph and gate outcomes from event log at cut timestamp. |
| **I7** | Every subject has a right of reply processed by the same gate | **Types:** `CivicReplyRecord` linked to `claimId`; same PoBV pipeline. **Tests:** reply flow uses identical C1–C6 and challenge window semantics. |

**Political data prohibition:** No type, event, log, or fixture may store a
member's political opinion, vote (electoral), party, affiliation, or belief.
**Tests:** `tests/cip-forbidden-political-fields.test.ts` scans civic event schemas.

### 7. Live operation and regulatory posture

| Topic | Posture |
| --- | --- |
| `ENVIRONMENT` / `LIVE_*` in `packages/config/src/flags.ts` | Unchanged (simulation defaults) |
| SkyRey mainnet issuance | `LICENSE_REQUIRED`, inactive in Live Capability Registry (ADR-0048) |
| Real-money SkyRey trading | `LICENSE_REQUIRED`, inactive |
| Testnet / simulation | Allowed under engineering gates |
| `legalReviewState` on regulated surfaces | `RESEARCH_REQUIRED` only; never `CONFIRMED_BY_COUNSEL` |

### 8. Governance-bounded default parameters

Defaults are bounds for simulation governance packages; production values require
human governance and remain non-authoritative in Wave 0:

| Parameter | Default | Notes |
| --- | --- | --- |
| `beta_plus` | 0.40 | Q32.32 fixed-point |
| `theta` | 0.67 | Bridging accept threshold |
| `delta` | 0.25 | Cross-viewpoint dispersion threshold (gate C4) |
| `quorum` | 15 | Minimum valid ballots after nullifier dedup |
| `iota` | 0.10 | Per-credential-issuer influence cap |
| `gamma` | 0.15 | Per-cluster influence cap |
| `epoch_days` | 7 | Emission epoch length |
| `challenge_window_days` | 14 | Institutional challenge period |
| `trusted_core_threshold` | 0.60 | Wilson lower bound on trusted core |

**P7.1 amendment (testnet.v2, `skyrey.verification.params.testnet.v2`):** adds `lambdaPlus` 0.28, `lambdaMinus` 0.38,
`theta` 0.60, `delta` 0.12, `phiMin` 0.05, `coreWindowEpochs` 4, `collusionZ` 3.0, `collusionMinShared` 10, and
simulator `ratingNoisePerMille` 15.
v2 uses absolute bridged level `mu + b_c` for C4 corroboration; v1 `beta_plus` semantics remain for testnet.v1 only.
Held-out adversarial seeds pass all P6.10 floors at the measured rates in `docs/architecture/SKYREY_WAVE6_POBV.md`.

All arithmetic in gate, emission, settlement, clearing, and reward paths uses
integer or fixed-point types (`bigint` minor units, `i128`, or Q32.32).

#### 8.1 P7.1 amendment — `skyrey.verification.params.testnet.v2`

Wave 6 recorded `testnet.v1` as BLOCKED: C4 compared the relative intercept `b_c`
to `beta_plus`, and correlated-surprise clustering chained honest in-camp
disagreement. P7.1 keeps `testnet.v1` bit-for-bit replayable and adds a v2 set.
v2 C4 uses the absolute level `level_c = mu + b_c`. Defaults below are the
search start; the frozen shipped v2 values after the calibration grid are
recorded in `docs/architecture/SKYREY_WAVE6_POBV.md`. A v2 set that misses a
floor stays BLOCKED. Floors are not weakened.

| Parameter | Default | Notes |
| --- | --- | --- |
| `lambda_plus` | 0.70 | CORROBORATED when `mu + b_c` ≥ this (Q32.32) |
| `lambda_minus` | 0.30 | DISPUTED when `mu + b_c` ≤ this (Q32.32) |
| `phi_min` | 0.10 | Dead zone on folded `f_v` for dispersion sides |
| `rolling_window_epochs` | 4 | Trusted-core fit uses last W epochs plus current |
| collusion `z` | 2.50 | Chance-corrected agreement / co-surprise threshold |
| `surprise_eps` | 0.30 | Residual threshold for a surprising rating |

v2 epoch roots add a rolling-window digest component. v1 roots stay 11 components.

### 9. Wave 0 scope (this repository phase)

**In scope for P0.5+ after this ADR:** package scaffolding, pure types,
validators, simulators, manifest capability registration, architectural linter
rules named above.

**Out of scope until later waves:** register `SKYREY_COIN` in chain genesis/state,
WISE emit, transfer, list, trade, live connectors, testimony plane enablement,
production activation flags.

## Alternatives considered

1. **Place L1–L4 entirely in `packages/sunrey-chain`.** Rejected: overloads chain
   owner with non-consensus civic domain logic and blurs oracle/productive
   boundaries.
2. **Place L1–L4 in `packages/human-economic-contribution`.** Rejected: different
   subject model (institutions vs human contribution), different invariants (I1–I4),
   and authority map already assigns human contribution to that owner only.
3. **Create `packages/civic-oracle` for verification.** Rejected: duplicates oracle
   consensus authority (`authority map id: oracle-consensus`); PoBV is not economic
   oracle consensus.
4. **Emit SkyRey from civic measure lenses.** Rejected: violates I1.
5. **Cap native assets at three in Exchange tests.** Rejected: violates open asset
   set requirement.

## Why rejected

Parallel packages would violate the production freeze and constitution single-owner
rule. Collapsing CIP into human-economic-contribution would break I2/I3 and confuse
monetary constitution boundaries. Measure-driven emission would create a
ranking-to-money primitive barred by I1 and SunRey growth attribution rules.

## Security implications

- Ballot privacy depends on nullifiers and blind credentials; compromise of
  verifier assignment salt is a governance rotation event, not silent repair.
- Anchors are commitments only; validators must not fetch external URLs (L5).
- SkyRey supply inconsistencies remain consensus-critical per Chunk 41 once
  `SKYREY_COIN` is registered.
- AI proposals are untrusted input until PoBV completes (I5).

## Compliance implications

Civic verification of public institutions and trading of a third native coin are
`RESEARCH_REQUIRED` in all jurisdictions modeled. This ADR is not counsel advice.
No production marketing, ticker assignment, or `CONFIRMED_BY_COUNSEL` labels.

## Operability implications

- L6 serving must surface stale chain anchors versus fresh off-chain graph state.
- Reversal and burn paths for SkyRey require operator playbooks tied to Evidence
  Vault records, not manual ledger edits.
- Parameter changes are governance events versioned in config packages.

## Migration implications

Introducing `SKYREY_COIN` to `NativeAssetRegistry` requires a versioned registry
schema migration (`REGISTRY_SCHEMA_VERSION` in
`packages/sunrey-chain/rust/crates/native-assets/src/registry.rs`) and must not
rewrite SunRey or MoonRey supply. Simulation genesis may start SkyRey at zero
issued.

## Unresolved questions

- Final Live Capability Registry ids for SkyRey issuance and trading.
- Correlation metric exact definition for collusion caps (must stay deterministic).
- Whether testimony plane ever activates under separate counsel review.
- Public ticker assignment (remains `NOT_ASSIGNED`).

## Status

**ACCEPTED_FOR_ENGINEERING** for simulation scaffolding only. Production
activation **NOT_ALLOWED**. Agents must not register SkyRey on chain, enable live
capabilities, or mark legal positions `CONFIRMED_BY_COUNSEL` without human review.