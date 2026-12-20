# SkyRey Wave 2 — WISE emission on testnet

**Legal review state:** `RESEARCH_REQUIRED` (not counsel advice)

Wave 2 binds `EMIT_EPOCH` **payload version 2** to an **anchored civic settlement root**. No SkyRey
enters circulation except the deterministic **WISE** result for that settlement.

## Parameters (P2.4 / testnet v2)

| Field | Value |
| --- | --- |
| `parameter_set_version` | `skyrey.emission.params.testnet.v2` |
| `Cap_e` | `10_000_000_000_000` scaled units (precision 6) |
| `phi_minor` (ppm) | `500_000` (50%) |
| P2.1 delay | `1` block after settlement anchor before matching `EMIT_EPOCH` |

## Payload versions

| Version | Profiles | Rule |
| --- | --- | --- |
| **1** | Development / simulation only with `skyrey.emission.params.development.v1` | Legacy arbitrary total ≤ cap (Wave 1). **Rejected on testnet** and rejected with testnet v2 parameter set. |
| **2** | Testnet (and any profile using `skyrey.emission.params.testnet.v2`) | Carries settlement root reference, full contribution list (epoch pseudonym + positive ΔR sum), and distribution. Total and shares must equal WISE. |

## Settlement → emission

1. Development settlement authority anchors `SkyReySettlementAnchorV1` (contributions + pseudonym→testnet-address mappings). **Never** a SunRey ID (I3). Wave 7 replaces direct address crediting with blind vouchers.
2. `EMIT_EPOCH` v2 cites the settlement header digest, replays contributions, and credits **mapped testnet addresses** exactly per WISE split.

## Out of scope

Exchange listing (Wave 3), civic sources/claims/gate (Waves 4–6). Settlement roots are submitted by the development settlement authority standing in for the Wave 6 gate.