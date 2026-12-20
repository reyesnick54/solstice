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

| Field | v2 | v3 (consensus / S4) |
| --- | --- | --- |
| `Cap_e` | Fixed `10_000_000_000_000` | Declining schedule (see below); epoch 1 matches v2 |
| `phi_minor` (ppm) | `500_000` (50%) | same |
| P2.1 delay | `1` block | same |
| Challenge window | `1_209_600` blocks | `10` blocks (qualification profile) |
| `blocks_per_epoch` | `0` (disabled) | `6` |

Already-accepted testnet transactions that cite v2 **must** continue to validate unchanged.

### Frozen active testnet set (`skyrey.emission.params.testnet.v3`)

| Field | Value |
| --- | --- |
| `parameter_set_version` | `skyrey.emission.params.testnet.v3` (**frozen** — changes require `testnet.v4`) |
| `cap_initial_minor` | `10_000_000_000_000` (epoch 1 matches v2) |
| `cap_floor_minor` | `100_000_000_000` |
| `decay_num` / `decay_den` | `99` / `100` |
| `decay_period_epochs` | `52` |
| `phi_minor_ppm` | `500_000` |
| P2.1 delay | `1` block |
| Challenge window (frozen metadata) | `1_209_600` blocks (14 days at 1s testnet block interval) |
| WISE split | `skyrey.wise.split.largest_remainder_by_pseudonym.v1` |
| Payloads | `NativeAssetEmitEpochV2`, `SkyReySettlementAnchorV1` |

**Declining cap (integer only).** For epoch index `e` (1-based):

1. `steps = (e - 1) / decay_period_epochs` (floor).
2. `c = cap_initial_minor`.
3. Repeat `steps` times: `c = (c * decay_num) / decay_den` (floor each multiplication).
4. `Cap_e = max(cap_floor_minor, c)`.

WISE verification, supply reports, and RPC expose `Cap_e` from this schedule.

**Nominal issuance bound (engineering, not a promise of mint).** If every epoch through `N` saturated WISE at `Cap_e`, cumulative nominal issuance is at most `S(N) = Σ_{e=1}^{N} Cap_e`. For `N = 520`, `S(520) = 4_972_132_099_541_984` scaled units (precision 6), verified by the shared 520-epoch vector in `packages/sunrey-chain/fixtures/protocol/skyrey-epoch-cap-schedule-520.json`. After the schedule reaches `cap_floor_minor`, each further epoch adds at most `cap_floor_minor` to `S(N)`.

**Governance (`RESEARCH_REQUIRED`).** Without an authorized `UpgradePlan` (`packages/sunrey-chain/src/governance`), a later parameter set may only lower `cap_initial_minor`, lower `cap_floor_minor`, or speed up decay; any other change requires `skyrey.emission.params.testnet.v4`.

## Payload versions

| Version | Profiles | Rule |
| --- | --- | --- |
| **1** | Development / simulation only with `skyrey.emission.params.development.v1` | Legacy arbitrary total ≤ cap (Wave 1). **Rejected on testnet** and rejected with testnet v2 parameter set. |
| **2** | Testnet (`testnet.v2` replay or active `testnet.v3`) | Carries settlement root reference, full contribution list (epoch pseudonym + positive ΔR sum), and distribution. Total and shares must equal WISE at `Cap_e` for the cited parameter set and epoch. |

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