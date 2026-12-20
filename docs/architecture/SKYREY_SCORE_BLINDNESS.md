# SkyRey emission score-blindness (CIP I1)

**Legal review state:** `RESEARCH_REQUIRED`

Wave 2 proves **invariant I1** on the **consensus path** that decides SkyRey issuance:
`apply_skyrey_settlement_anchor` → `verify_emit_epoch_v2` / `wise.rs` → `apply_emit_epoch`.
Coin amounts and distribution shares depend only on gate-settled work aggregates and
governance parameters (`Cap_e`, `phi`), never on civic scores, measures, or lens outputs.

## Enforcement layers

| Layer | Mechanism | Location |
| --- | --- | --- |
| **Types** | `WithoutI1ForbiddenFieldNames` / `compile_fail` remove `score` / `measure` / `lens` / `rank` / `gap` / `index` from consensus structs | TS: `packages/sunrey-chain/src/skyrey/emission/score-blindness.type-test.ts`; Rust: `emit_epoch.rs`, `skyrey_settlement.rs`, `civic_settlement.rs`, `emission/*.rs` |
| **Imports** | `cip-i1-score-blindness-import` bans civic measures and `lens` / `measure` / `score` path segments in `native-assets`, `fees`, `rpc`, `execution`, and TS emission/settlement modules | `tools/architectural-linter/src/skyrey-constitution.ts` |
| **Identifiers** | `cip-i1-score-blindness-identifier` bans identifiers containing `lens`, `measure`, or `score` on those paths | same |
| **Metamorphic (consensus)** | Apply authorized settlement + `EMIT_EPOCH` v2 under `skyrey.emission.params.testnet.v3`; decoy civic outputs in the test wrapper never change ledger canonical bytes or the native-asset state root | Rust: `packages/sunrey-chain/rust/crates/native-assets/src/emission/metamorphic.rs` (`metamorphic_consensus_emission_ignores_decoy_outputs`); TS wire builders: `packages/sunrey-chain/src/skyrey/emission/consensus-metamorphic.ts` + `score-blindness.test.ts` |

## Types under proof (consensus)

- **`SkyReySettlementAnchorPayload`** (`SkyReySettlementAnchorV1`) — `skyrey_settlement.rs`, `skyrey/settlement/skyrey-settlement-anchor.ts`
- **`CivicSettlementReversalPayload`** (`CivicSettlementReversalV1`) — `civic_settlement.rs`
- **`EmitEpochPayload`** (`NativeAssetEmitEpochV1` / `V2`) — `emit_epoch.rs`, `native-assets/emit-epoch.ts`
- **Reference-only (not validator execution):** `SettledWork`, `EmissionComputation`, `CivicSettlementRootPayload`, `EmitEpochV2Payload` in `packages/sunrey-chain/src/skyrey/emission/` — documented helpers; metamorphic proofs target the consensus path above, not `compute_emission_computation`.

## Parameter sets

- **`skyrey.emission.params.testnet.v2`** — replay of already-accepted testnet history only.
- **`skyrey.emission.params.testnet.v3`** — Wave 2 stabilisation; metamorphic and new emission rule changes use v3.

## Tests (run in CI)

```bash
# TypeScript compile-time + metamorphic (includes Rust consensus subprocess)
node --experimental-strip-types --test packages/sunrey-chain/src/skyrey/emission/score-blindness.test.ts
node --experimental-strip-types --test tests/cip-invariant-i1-no-measure-to-money.test.ts

# Rust metamorphic + compile_fail doc tests
cd packages/sunrey-chain/rust && cargo test -p sunrey-native-assets emission::metamorphic && cargo test --doc -p sunrey-native-assets

# Linter fixtures (message must cite I1)
node --experimental-strip-types --test tools/architectural-linter/src/skyrey-constitution.test.ts
```

## Linter fixtures

Deliberate violations live under `tools/architectural-linter/fixtures/skyrey-i1/` and are
asserted in `skyrey-constitution.test.ts` (excluded from the repository-wide scan).

## Consensus note

`NativeAssetEmitEpochV1` (Wave 1) behaviour is unchanged. Mainnet SunRey/MoonRey golden ledger bytes remain governed by
`mainnet_ledger_canonical_bytes_unchanged_without_skyrey` in `crates/native-assets/src/lib.rs`.