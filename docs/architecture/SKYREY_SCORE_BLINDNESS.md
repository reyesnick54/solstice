# SkyRey emission score-blindness (CIP I1)

**Legal review state:** `RESEARCH_REQUIRED`

Wave 2 proves **invariant I1** for SkyRey epoch emission: coin amounts and
distribution shares are computed only from gate-settled work aggregates and
governance parameters (`Cap_e`, `phi`), never from civic scores, measures, or
lens outputs.

## Enforcement layers

| Layer | Mechanism | Location |
| --- | --- | --- |
| **Types** | `WithoutI1ForbiddenFieldNames` removes `score` / `measure` / `lens` / `rank` / `gap` / `index` field names from `SettledWork`, `EmissionComputation`, `CivicSettlementRootPayload`, and `EmitEpochV2Payload` | `packages/sunrey-chain/src/skyrey/emission/` |
| **Types (Rust)** | `compile_fail` doc tests on the same four surfaces | `packages/sunrey-chain/rust/crates/native-assets/src/emission/*.rs` |
| **Imports** | `cip-i1-score-blindness-import` bans `packages/civic-integrity/src/measures` and path segments `lens`, `measure`, `score` in Rust `native-assets`, `fees`, `rpc`, and TS emission/settlement modules | `tools/architectural-linter/src/skyrey-constitution.ts` |
| **Identifiers** | `cip-i1-score-blindness-identifier` bans identifiers containing `lens`, `measure`, or `score` on those paths | same |
| **Metamorphic** | Emission context carries decoy civic digests (random / inverted / zeroed); `E_e` and shares are bit-identical | TS: `packages/sunrey-chain/src/skyrey/emission/score-blindness.test.ts`; Rust: `crates/native-assets/src/emission/metamorphic.rs` |

## Types under proof

- **`SettledWork`** — gate settlement work tree (`settled-work.ts` / `settled_work.rs`)
- **`EmissionComputation`** — WISE result \(E_e = \min(Cap_e, \lfloor \phi \cdot W_e / 10^6 \rfloor)\) and pro-rata shares
- **`CivicSettlementRootPayload`** — `CIVIC_SETTLEMENT_ROOT` anchor (`civic-settlement-root.ts` / `civic_settlement_root.rs`)
- **`EmitEpochV2Payload`** — `NativeAssetEmitEpochV2` binding (`emit-epoch-v2.ts` / `emit_epoch_v2.rs`)

## Tests (run in CI)

```bash
# TypeScript compile-time + metamorphic
node --experimental-strip-types --test packages/sunrey-chain/src/skyrey/emission/score-blindness.test.ts
node --experimental-strip-types --test tests/cip-invariant-i1-no-measure-to-money.test.ts

# Rust metamorphic + compile_fail doc tests
cd packages/sunrey-chain/rust && cargo test -p sunrey-native-assets emission:: && cargo test --doc -p sunrey-native-assets emission::

# Linter fixtures (message must cite I1)
node --experimental-strip-types --test tools/architectural-linter/src/skyrey-constitution.test.ts
```

## Linter fixtures

Deliberate violations live under `tools/architectural-linter/fixtures/skyrey-i1/` and are
asserted in `skyrey-constitution.test.ts` (they are excluded from the repository-wide scan).

## Consensus note

`NativeAssetEmitEpochV1` (Wave 1) behaviour is unchanged. V2 types are additive for
Wave 2 settlement binding; mainnet SunRey/MoonRey golden ledger bytes remain governed by
`mainnet_ledger_canonical_bytes_unchanged_without_skyrey` in `crates/native-assets/src/lib.rs`.