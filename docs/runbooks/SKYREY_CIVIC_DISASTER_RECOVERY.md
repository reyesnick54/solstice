# SkyRey civic disaster recovery

Operator runbook for restoring the **Civic Integrity Protocol (CIP)** record after
database loss, node failure, dropped `EvidenceAnchor` transactions, corruption, or
custodian loss. **Simulation and testnet only** until live SkyRey capabilities activate
under counsel-approved ceremony.

This runbook does **not** mint SkyRey Coin, enable `TESTIMONY_VAULT_ENABLED`, flip
`LIVE_*` flags, or reanchor **mainnet** anchors (mainnet SkyRey anchors are out of
scope in the current repository state).

## Detection signals

| Signal | Likely cause | First action |
| --- | --- | --- |
| Civic API returns empty graph while chain anchors exist | PostgreSQL civic store lost or restored stale | Begin **store loss** rebuild (below) |
| `EvidenceAnchor` tx missing on chain but vault row present | Dropped before finality / testnet reset | **Reanchor** identical payload |
| Export manifest digest mismatch | Tampering or partial restore | **Corruption scan**; do not auto-repair |
| Event stream gap with mismatched `envelopeDigest` | Partial event log copy | Replay from sequence `0` using fixture catalog |
| Sealed privacy blobs fail to open | Operator key ceremony required | Wave 7 hybrid KEM recovery path |
| Testimony decrypt fails after custodian departures | Share destruction beyond 3-of-5 threshold | See **limits** (irrecoverable testimonies) |

## Decision tree

1. Confirm `ENVIRONMENT` is `simulation` (or approved testnet rehearsal).
2. If **only** the application database is lost → **store loss** path.
3. If the **node** restarted empty → same rebuild path (stateless rehydrate).
4. If chain shows **missing anchor tx** but hashes are unchanged → **reanchor** path.
5. If digests disagree with anchored roots → **incident** (not reanchor); escalate compliance.
6. After restore → `npm run skyrey:dr-drill` (simulation) and `npm run skyrey:performance`.

## Store loss — rebuild civic PostgreSQL

Rebuild from durable sources only (no mutable pipeline cache):

1. Evidence Vault export for civic kinds (`cip.*` rows on the evidence schema).
2. Snapshot bytes keyed by `snapshotDigest` (object store or export bundle).
3. Anchored evidence batches and claim-engine batches (`anchoredBatches` metadata).
4. Integrity export NDJSON (`/v1/integrity/export` pages concatenated).
5. Measure store snapshot (Wave 8 fixtures in simulation).

```bash
# Simulation drill (digest-identical report; wall clock only in runMetadata)
npm run skyrey:dr-drill

# Offline evidence walkthrough (Wave 4 fixtures)
npm run demo:civic-evidence
```

**Verification**

- Monthly / milestone graph snapshot digests match values recorded at anchor time.
- Evidence batch Merkle roots match anchored `batchRoot` values.
- Claim proposal batch root matches anchored claim batch.
- `rebuildAsOf` on the integrity export succeeds (manifest + record digests).

## Event log replay

Canonical civic events are `cip.api_envelope.v1` frames (see Wave 9 AsyncAPI).

```bash
# Conformance (includes envelope digest checks)
node --experimental-strip-types --disable-warning=ExperimentalWarning --test tests/conformance/civic-api/run.mjs
```

Replay from sequence `0` must reproduce byte-identical envelopes for the same fixture
catalog input.

## Reanchoring dropped `EvidenceAnchor` transactions

Use when the payload is unchanged but the chain no longer carries the tx id
(testnet reset or pre-finality drop).

- Resubmit the **identical** `{ vaultRecordHash, schemaId, purpose }` payload.
- Record a `ReanchorRecordV1` (`originalPurpose`, `root`, `missingTxId`, `newTxId`, `reason`, `at`).
- **Refuse** when `networkProfile` is mainnet.
- **Refuse** when recomputed root differs from recorded root (incident).

The drill harness exercises idempotent reanchor in simulation.

## Corruption scan

Run a digest recompute pass over persisted civic rows. Report every `{ recordId, expectedDigest, storedDigest }` mismatch.

**Do not** silently repair rows in place; replace from Evidence Vault + export or open an incident.

## Sealed privacy state (Wave 7)

Operator-sealed blobs (`src/privacy/sealed-state.ts`) use ML-KEM-768 + X25519 hybrid
envelopes from `packages/security`. Recovery requires the operator secret key material
provisioned through the **ceremony simulation** path in engineering environments.

## Testimony vault custodian loss (Wave 10)

Shamir **3-of-5** shares: losing **two** custodians remains recoverable; losing **three**
destroys the data key by design — those testimonies are **not** recoverable.

`TESTIMONY_VAULT_ENABLED` remains `false`; live testimony recovery requires future
license and ceremony approval.

## Approvals

| Action | Approver |
| --- | --- |
| Simulation DR drill (`skyrey:dr-drill`) | Engineering operator |
| Testnet reanchor rehearsal | Civic platform SRE + compliance observer |
| Production reanchor / store rebuild | **Not in scope** until live capabilities activate |
| Incident (root mismatch) | Compliance + security; no automated repair |

## Limits

- Losing **three** testimony custodians loses affected testimonies **by design**.
- Reanchoring **refuses mainnet** in this repository state.
- DR rebuild does **not** issue Execution Authority, post ledger journals, or mint coins.
- Performance and drill reports are **engineering measurements**, not compliance certification.

## Related

- `docs/runbooks/SUNREY_DISASTER_RECOVERY_MASTER_RUNBOOK.md`
- `docs/architecture/SKYREY_WAVE9_API_PLATFORM.md`
- `docs/architecture/SKYREY_WAVE10_TESTIMONY_VAULT.md`