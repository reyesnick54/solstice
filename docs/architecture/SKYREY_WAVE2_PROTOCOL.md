# SkyRey Wave 2 — WISE emission on testnet

**Legal review state:** `RESEARCH_REQUIRED` (not counsel advice)

Wave 2 binds `EMIT_EPOCH` **payload version 2** to an **anchored civic settlement root**. No SkyRey
enters circulation except the deterministic **WISE** result for that settlement.

## Parameters

### Historical replay (`skyrey.emission.params.testnet.v2`)

| Field | Value |
| --- | --- |
| `parameter_set_version` | `skyrey.emission.params.testnet.v2` |
| `Cap_e` | Fixed `10_000_000_000_000` scaled units (precision 6) for every epoch |
| `phi_minor` (ppm) | `500_000` (50%) |
| P2.1 delay | `1` block after settlement anchor before matching `EMIT_EPOCH` |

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
| Challenge window | `1_209_600` blocks (14 days at 1s testnet block interval) |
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

1. Development settlement authority anchors `SkyReySettlementAnchorV1` (contributions + pseudonym→testnet-address mappings). **Never** a SunRey ID (I3). Wave 7 replaces direct address crediting with blind vouchers.
2. `EMIT_EPOCH` v2 cites the settlement header digest, replays contributions, and credits **mapped testnet addresses** exactly per WISE split.

## Out of scope

Exchange listing (Wave 3), civic sources/claims/gate (Waves 4–6). Settlement roots are submitted by the development settlement authority standing in for the Wave 6 gate.