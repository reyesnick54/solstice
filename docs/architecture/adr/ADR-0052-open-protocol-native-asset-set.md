# ADR-0052 Open protocol-native asset set

**Engineering status:** ACCEPTED  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** PARTIAL (Wave 0 removes currency-count limits; registry generalization is Wave 1)  
**Affected subsystems:** `packages/sunrey-chain` native-assets, `packages/sunrey-exchange`, Chunk 41 / Chunk 71 monetary constitution  
**Depends on:** Chunk 41 dual-native-assets, Chunk 71 monetary authority  

## Context

SunRey Chain launched with SunRey Coin and MoonRey Coin as the first
protocol-native assets. Documentation and guard tests previously stated that
no "third currency" could exist, which blocked registering additional
protocol-native assets (for example SkyRey Coin) without rewriting constitution
text and linter rules.

The Exchange already lists instruments through listing governance; native
settlement legs must reference assets registered in the canonical native-asset
registry, not an implicit pair cap.

## Decision

The protocol-native **asset set is open**. Additional fungible native assets may
be registered through native-asset governance and Chunk 71 monetary constitution
updates. SunRey Coin and MoonRey Coin remain distinct first-class assets; new
assets do not replace them.

Constraints that **remain**:

- No fixed cross-asset ratio, numeraire, or implicit conversion between native coins
- No coin issuance or listing outside governed registry and listing processes
- Fiat settles on the canonical Ledger; registered native coins settle on custody or chain rails
- Production activation and live trading for new assets follow existing capability and licence gates

Wave 0 removes currency-count limits in text and guard tests only. Behavioral
generalization of every consumer of `NATIVE_ASSET_IDS` is explicitly Wave 1+.

## Consequences

- `AGENTS.md`, architecture constitution notes, and ACCESS-09 posture literals must not forbid a third native asset by count
- Engineering closure must prove a constitution path for **every** entry in the native-asset registry, not an exact pair
- Future assets require registry rows, counsel review where applicable, and Exchange listing governance — not ad-hoc string literals in clearing code