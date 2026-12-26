# ADR-0052 — SkyRey Coin as third protocol-native asset and unbounded native-asset set

**Engineering status:** ACCEPTED_FOR_ENGINEERING (implemented on testnet through Waves 1–3; production locked)  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** IMPLEMENTED (testnet / simulation); mainnet issuance and live trading LICENSE_REQUIRED  
**Affected subsystem:** `packages/sunrey-chain` (`native-assets`, Civic Integrity Protocol), `packages/sunrey-exchange` (listing governance)  
**Depends on:** ADR-0026, ADR-0031, ADR-0048, Chunk 41 (`docs/architecture/chunk-41-dual-native-assets.md`)  
**Related:** ADR-0053 (CIP placement), ADR-0054 (CIP open-source component selection)  
**Specification:** *SkyRey Civic Integrity Protocol Specification* (December 2026) — normative for CIP invariants and emission semantics in later waves.

## Context

SunRey Chain today registers exactly two protocol-native fungible assets —
SunRey Coin and MoonRey Coin — in the native-asset registry
(`packages/sunrey-chain/rust/crates/native-assets`). The Rust
`NativeAssetId` enum is a closed two-variant type with a fixed
`all()` slice of length two; the TypeScript monetary constitution at
`packages/sunrey-chain/src/economics/constitution.ts` builds policy for
`SUNREY_COIN` and `MOONREY_COIN` only. Chunk 41 documents the dual-asset
table. ADR-0026 established distinct first-class native assets with integer
minor units and `NOT_ASSIGNED` tickers.

Product direction admits a **third** protocol-native coin, **SkyRey Coin**
(`SKYREY_COIN`), earned only through verified work on public institutional
records under the **Civic Integrity Protocol (CIP)** and tradable on the
canonical SunRey Exchange like the existing native coins. Several repository
strings still imply a hard cap of two native currencies (for example
`AGENTS.md` and ACCESS-09 exchange notes reference “no third currency”).
Those formulations conflict with a data-driven native-asset registry and
listing governance; they are retired by this decision in documentation
waves (P0.4), not by silent code change.

This record is **Wave 0**: it admits the asset and unbounded asset-set
architecture. It does **not** register SkyRey in chain state, emit, transfer,
list, trade, or add live connectors.

### Civic Integrity Protocol — binding invariants

Later CIP implementation must enforce:

| ID | Invariant |
| --- | --- |
| I1 | No coin amount, emission, reward, fee, price, or listed instrument may be computed from or reference any civic score, measure, or lens output. |
| I2 | Subjects are public institutions (`PUBLIC_AUTHORITY`, `INSTITUTION`, `JURISDICTION`), never people. |
| I3 | Nothing may store or derive a link between a person's identity and their verification ballots or rewards. |
| I4 | No SunRey composite ranking of any country or institution. |
| I5 | AI only proposes; only the verification gate may change a claim's status. |
| I6 | Everything is append-only and reproducible as of any date. |
| I7 | Every subject has a right of reply processed by the same gate. |

No type, event, log, or fixture may store any member's political opinion,
vote, party, affiliation, or belief.

## Decision

### 1. SkyRey Coin — registry parameters (Wave 1 registers; Wave 0 defines)

SkyRey Coin is admitted as SunRey Chain's third protocol-native fungible
asset with the following immutable registry fields, modelled on Chunk 41 and
existing entries in
`packages/sunrey-chain/rust/crates/native-assets/src/registry.rs`:

| Field | Value |
| --- | --- |
| `asset_id` | `SKYREY_COIN` |
| Display name | SkyRey Coin |
| Asset class | `FUNGIBLE_NATIVE_ASSET` |
| Precision | 6 |
| Maximum quantity | `10^38 - 1` scaled units (same bound as SunRey / MoonRey today) |
| Public ticker | `NOT_ASSIGNED` |
| Status (when registered) | `ACTIVE` at protocol-defined activation height on permitted networks |

Internal `asset_id` is immutable. Display metadata may be versioned.
No public ticker (`SKY`, `SKR`, `SKYREY`, or similar) is assigned in this ADR.

Do **not** create `packages/skyrey-coin`, a second chain, ledger, mint, or
oracle consensus engine.

### 2. Native asset count — no protocol limit

1. SunRey Chain and the SunRey Exchange support **any number** of
   protocol-native assets. The set is **data-driven** from the canonical
   native-asset registry and exchange listing governance.
2. **Wave 1** replaces the two-variant `NativeAssetId` enum and the
   two-element `all()` in `native-assets` with a registry-backed identifier
   model. No new rule, constant, enum assumption, or test may cap asset count.
3. The Exchange does **not** issue coins. There is **no** fixed exchange
   ratio between SunRey Coin, MoonRey Coin, SkyRey Coin, or any future native
   asset.
4. Engineering wave **P0.4** removes misleading “no third currency” wording
   from `AGENTS.md` and aligned ACCESS-09 documentation while preserving the
   rules above. That text change is not part of this ADR file commit scope
   when Wave 0 is docs-only; the **decision** is recorded here regardless.

### 3. Network scope

| Profile | SkyRey registry / CIP simulation | Issuance & real-money trading |
| --- | --- | --- |
| Development / simulation | Permitted in engineering once implemented | Simulation only; no live connectors |
| Testnet | Permitted when registered | Testnet issuance and trading per testnet policy |
| Mainnet | Registry row may exist when governance activates it | **LICENSE_REQUIRED** until Live Capability Registry entries declared in wave **P0.9** are activated with licence evidence per ADR-0048 |

Mainnet SkyRey issuance and customer-funds SkyRey trading stay inactive in
committed `ENVIRONMENT` / `LIVE_*` defaults. This ADR does not flip flags or
mark `PRODUCTION_READY`, `PRODUCTION_ACTIVE`, or `LIVE_CONNECTIVITY_ENABLED`.

### 4. Issuance — work-indexed emission only

SkyRey supply enters circulation **only** through work-indexed epoch emission
defined by the December 2026 CIP specification:

\[
E_e = \min(Cap_e,\, \phi \cdot W_e), \quad
W_e = \sum_{\text{settled claims}} \sum_{\text{verifiers}} \max(0,\, \delta R_v)
\]

Execution is a dedicated **`EMIT_EPOCH`** chain transaction type (to be
specified in Wave 1+ protocol encoding). Properties:

- Generic **`NATIVE_ASSET_ISSUE`** for `SKYREY_COIN` is **refused** by consensus.
- The development native-asset **faucet** must not issue SkyRey.
- Quantities are integers (`bigint` / `i128` / Q32.32 fixed point). No
  floating point and no `Math.random` on emission, settlement, clearing, or
  reward paths.
- Emission honors **I1 (score-blindness)**: \(W_e\), \(E_e\), fees, and prices
  are independent of civic scores, measures, or lens outputs.

SunRey and MoonRey issuance classes remain governed by their existing
constitution and Chunk 41 / Chunk 44 paths; SkyRey does not reuse
`MoonReyIssuanceAuthorityPort` or unrestricted `NATIVE_ASSET_ISSUE`.

### 5. Score-blindness (I1) in markets

Listing governance may admit SkyRey pairs (simulation examples: SKY/SUN,
SKY/MOON, and fiat-quoted instruments where simulation policy allows).
Every listed instrument's economics — fees, margin, quotes, and clearance —
must remain **score-blind**. No yield, APY, APR, percentage-return, or
growth-rate field may be attached to SkyRey or CIP objects.

### 6. Trading on the canonical Exchange

SkyRey Coin is **listable** on `packages/sunrey-exchange` through existing
listing governance. Fiat legs settle on the canonical Ledger under Execution
Authority. Native legs move on canonical custody or native chain rails only.
**Real-money** SkyRey trading is gated by the Compliance Kernel and the Live
Capability Registry (P0.9 capabilities, ADR-0048); default posture remains
off.

### 7. Relationship to SunRey / MoonRey authorized supply

SkyRey supply is **independent**. It does not consume, dilute, or convert
from the authorized SunRey Coin or MoonRey Coin supply envelopes (including
production-candidate “10 billion”-class authorization parameters when
configured). No fixed SunRey/MoonRey/SkyRey ratio exists.

### 8. Wave 0 scope boundary

Until follow-on waves land, engineers must **not**:

- Add `SKYREY_COIN` to live registry state, genesis, or monetary constitution arrays
- Emit, transfer, burn, lock, or unlock SkyRey on chain
- List or trade SkyRey on the Exchange in production paths
- Activate live CIP connectors or customer-funds capabilities

Simulation scaffolding and interface contracts for CIP and `EMIT_EPOCH` may
appear in later waves under `packages/sunrey-chain` only.

## Alternatives considered

- **Treat SkyRey as an ERC-20 / application token off-chain.** Rejected: native
  settlement and supply reconciliation belong on the canonical chain module
  (ADR-0026, Chunk 41).
- **Keep a permanent two-asset enum.** Rejected: blocks third and subsequent
  protocol-native assets and forces misleading “third currency” guards.
- **Issue SkyRey via `NATIVE_ASSET_ISSUE` or faucet.** Rejected: breaks
  work-indexed emission and CIP verifier economics.
- **Tie emission to civic scores or institution rankings.** Rejected: violates
  I1 and I4.

## Why rejected

See alternatives. Score-linked or person-linked designs violate CIP invariants
and create regulatory and safety surfaces this repository does not authorize.

## Security implications

- Identity–ballot linkage (I3) is a critical privacy failure mode; storage
  and derivation paths must be auditable and absent by construction.
- Score-blind emission prevents market manipulation via lens outputs.
- `EMIT_EPOCH` must be consensus-gated, replay-protected, and append-only (I6).
- AI proposals (I5) must not bypass the verification gate.

Cryptography for CIP and chain signing remains ADR-0009 / ADR-0024 suites;
do not invent primitives.

## Compliance implications

SkyRey Coin, CIP verifier rewards, and related exchange listings are
**unclassified simulation** artifacts. **Legal review state:**
`RESEARCH_REQUIRED`. This ADR is **not** `CONFIRMED_BY_COUNSEL`. Mainnet
issuance and real-money trading require licence evidence on P0.9 capabilities
before activation.

## Operability implications

- Supply reconciliation for SkyRey follows Chunk 41:
  `issued - burned = circulating + locked`; mismatches are consensus-critical.
- Reproducibility (I6) requires deterministic epoch boundaries and settled-claim
  snapshots.
- Right of reply (I7) is an operability workflow on the same gate as verification.

## Migration implications

SkyRey genesis quantity is **zero** unless a later governance-approved manifest
evidences otherwise. No hidden premine. Wave 1 registry migration must not
reinterpret SunRey or MoonRey balances.

## Consequences (later PRs — not this Wave 0 ADR)

| Area | Owner | Change |
| --- | --- | --- |
| Asset table & operations | Chunk 41 doc, `native-assets` crate | Add SkyRey row; `EMIT_EPOCH`; refuse generic issue |
| Data-driven asset ids | `native-assets` Rust + TS | Replace two-variant enum / `all()` |
| Monetary constitution | `packages/sunrey-chain/src/economics/constitution.ts` | Third asset policy; SkyRey issuance class |
| Dual-economy assertions | Engineering-closure / linter tests | Remove two-asset-only assumptions |
| Access economy dual-token types | `packages/access-economy` | Compose with expanded native set |
| Exchange copy | `AGENTS.md`, manifest ACCESS-09 notes | P0.4 — drop “no third currency”; keep no-issuance / no-fixed-ratio |
| Live capabilities | `packages/config/src/live-capabilities.ts` | P0.9 — SkyRey mainnet issuance & trading gates |
| CIP implementation | `packages/sunrey-chain` (TBD module path) | Verifier gate, institutional subjects, epoch emitter |

## Unresolved questions

1. Exact `Cap_e` and \(\phi\) scheduling for production (parameter packages,
   not this ADR).
2. Public ticker assignment process (remains `NOT_ASSIGNED` until human decision).
3. Jurisdiction-specific listing and issuance corridors (Kernel / operating scope).
4. Formal protocol encoding of `EMIT_EPOCH` beside existing native-asset ops.
5. Regulatory classification of verifier compensation in each corridor.

## Status

**ACCEPTED_FOR_ENGINEERING** — SkyRey Coin and the open native-asset set are
implemented on testnet (registry-backed asset ids, WISE emission, `EMIT_EPOCH`,
settlement anchors, testnet Exchange markets; Waves 1–3). Wave 11 reconciliation
folded the duplicate `ADR-0052-open-protocol-native-asset-set.md` (merged in
parallel during Wave 0) into this record; its decision — an open asset set with no
fixed cross-asset ratio, no numeraire and no issuance outside governed registry and
listing processes — is section 2 above. Legal confidence:
**RESEARCH_REQUIRED**. Production mainnet issuance and real-money SkyRey
trading: **not allowed** without P0.9 capability activation and counsel
review.