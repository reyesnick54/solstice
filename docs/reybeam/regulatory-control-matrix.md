# ReyBeam regulatory control matrix (money movement)

**Not legal advice.** This matrix records engineering control posture for
ReyBeam money-movement topics. It does not authorize production, grant a
licence, or substitute for counsel review.

Machine-readable source: [`regulatory-control-matrix.json`](./regulatory-control-matrix.json).

## Rules

- Every money-movement row uses `legalReviewState` **`RESEARCH_REQUIRED`** or
  **`LICENSE_REQUIRED`** only.
- **No** row is `CONFIRMED_BY_COUNSEL`.
- Live activation follows ADR-0048 (`reybeam-offline-transfer` remains
  `LICENSE_REQUIRED` with no adapter files on `main`).
- Financial mutation always requires materialized `ActionIntent`, Compliance
  Kernel decision, verified Execution Authority, and `Ledger.postJournal`.

## Rows

| ID | Topic | Money movement | Legal review | Activation |
| --- | --- | --- | --- | --- |
| `reybeam.offline-settlement-intent-carry` | Offline possession / transport of settlement intents | yes | RESEARCH_REQUIRED | DISABLED |
| `reybeam.offline-transfer-settlement-action` | `REYBEAM_OFFLINE_TRANSFER_SETTLEMENT` intent | yes | RESEARCH_REQUIRED | DISABLED |
| `reybeam.live-offline-peer-transfer` | Live offline peer transfer capability | yes | LICENSE_REQUIRED | LICENSE_REQUIRED |
| `reybeam.borrowed-link-settlement-uplink` | Borrowed-link uplink of sealed bundles | yes | RESEARCH_REQUIRED | LICENSE_REQUIRED |
| `reybeam.relay-store-and-forward-value` | Relay store-and-forward of value payloads | yes | RESEARCH_REQUIRED | LICENSE_REQUIRED |
| `reybeam.relay-chain-settlement-handoff` | Relay chain handoff to settlement port | yes | RESEARCH_REQUIRED | LICENSE_REQUIRED |
| `reybeam.financial-receipt-settled` | `SETTLED` financial receipt scope | yes | RESEARCH_REQUIRED | DISABLED |
| `reybeam.messaging-money-request` | Money request message (non-settling) | no | RESEARCH_REQUIRED | LICENSE_REQUIRED |

See ADR-0049 for receipt scope vocabulary and ADR-0051 for open device-key
custody decisions that affect offline signing evidence.