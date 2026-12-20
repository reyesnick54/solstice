# SkyRey Wave 2 — WISE emission on testnet

**Legal review state:** `RESEARCH_REQUIRED` (not counsel advice)

Wave 2 binds `EMIT_EPOCH` **payload version 2** to an **anchored civic settlement root**. No SkyRey
enters circulation except the deterministic **WISE** result for that settlement.

## Formulas (I1 — score-blind)

For epoch \(e\) with settled work \(W_e\) in minor units (precision 6):

- \(E_e = \min(Cap_e, \lfloor \phi \cdot W_e \rfloor)\) with \(\phi\) in ppm (`phi_minor_ppm`)
- Shares: proportional split on sorted `epoch_pseudonym` with largest-remainder (see `packages/sunrey-chain/rust/crates/native-assets/src/wise.rs`)

## Parameter sets

| Set | Use |
| --- | --- |
| `skyrey.emission.params.testnet.v2` | History replay only (14-day challenge window; no epoch boundary rule) |
| `skyrey.emission.params.testnet.v3` | Current testnet qualification (S4): 10-block challenge window, 6 blocks/epoch boundary, max epoch 520 |

| Field | v2 | v3 |
| --- | --- | --- |
| `Cap_e` | `10_000_000_000_000` | same |
| `phi_minor` (ppm) | `500_000` (50%) | same |
| P2.1 delay | `1` block | same |
| Challenge window | `1_209_600` blocks | `10` blocks |
| `blocks_per_epoch` | `0` (disabled) | `6` |

## Payload versions

| Version | Profiles | Rule |
| --- | --- | --- |
| **1** | Development / simulation only with `skyrey.emission.params.development.v1` | Legacy arbitrary total ≤ cap (Wave 1). **Rejected on testnet**. |
| **2** | Testnet v2 / v3 | Carries settlement root reference, full contribution list, and WISE distribution. |

## Settlement → emission

1. Development settlement authority anchors `SkyReySettlementAnchorV1`. **Wave 6** replaces this with the verification gate.
2. `EMIT_EPOCH` v2 cites the settlement header digest (permissionless relayer on testnet).
3. v3 requires `height >= epoch * blocks_per_epoch` before anchoring.

## Challenge window (v2/v3)

- v2: `CHALLENGE_HOLD` for `SKYREY_CHALLENGE_WINDOW_BLOCKS_TESTNET`; `CIVIC_SETTLEMENT_REVERSAL` inside the window.
- v3: shorter window for qualification; same reversal semantics on testnet parameter sets.

## Qualification (S4)

- Four-validator harness: `packages/sunrey-chain/rust/crates/node/tests/skyrey_protocol.rs`
- Stress lab: `packages/sunrey-chain/src/economics/skyrey-stress.ts`
- Demo: `npm run demo:skyrey-emission`

Threat model (rejected uniformly on all validators): development v1/v2 arbitrary emit on testnet, bad settlement anchor, early epoch anchor, early/over-cap/tampered `EMIT_EPOCH`, unauthorized reversal, SkyRey faucet/issue, SkyRey fees, mainnet-profile operations.

## Wave 6 boundary

The **development settlement authority** is replaced by the **Civic verification gate**; settlement roots then come from gate output, not direct testnet address maps.

## Out of scope

Exchange listing (Wave 3), civic sources/claims/gate implementation (Waves 4–6).