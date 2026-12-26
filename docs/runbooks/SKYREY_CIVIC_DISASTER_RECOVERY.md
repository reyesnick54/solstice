# SkyRey Civic Disaster Recovery Runbook

Operator runbook for **Civic Integrity Protocol (CIP)** store loss, anchor gaps,
and corruption detection. Engineering simulation until production activation.

**Does not flip `LIVE_*` flags, issue Execution Authority, or reanchor on mainnet.**

## Authority order

1. **Evidence Vault** (hash-chained, cross-service)
2. **SunRey Chain EvidenceAnchor** transactions (hashes only)
3. **Integrity export** (P9.3 NDJSON — verifiable without PostgreSQL)
4. **Civic PostgreSQL** (`civic_integrity` schema) — disposable projection

PostgreSQL is **not** authoritative for civic graph digests, epoch roots, or claim
batch roots. Rebuild from vault + anchors before trusting API read models.

## Prerequisites

- `ENVIRONMENT=simulation` for drills (`npm run skyrey:dr-drill`)
- Evidence Vault rows restored or replicated from backup
- Snapshot object store bytes for every non-quarantined `snapshotDigest`
- Index of EvidenceAnchor `txId` → `{ purpose, root, vaultRecordHash, schemaId }`
- Incident commander for any `ROOT_MISMATCH` (reanchor forbidden)

## Quick commands

```bash
# Full civic DR drill (deterministic report digest; wall clock only in runMetadata)
npm run skyrey:dr-drill

# Targeted assurance tests (included in `npm test` / unit suite via tests/*.test.ts)
node --experimental-strip-types --disable-warning=ExperimentalWarning --test --test-reporter=spec tests/skyrey-disaster-recovery.test.ts

# Independent export verification (P9.8)
npx sunrey-verify rebuild-as-of -- export.ndjson
```

## Scenario A — Civic PostgreSQL total loss

1. **Stop writers** to civic API and graph projection workers.
2. **Restore Evidence Vault** from the latest verified backup; run chain verify:
   - `scanEvidenceVaultRecordCorruption` must return **no** mismatches (never silent repair).
3. **Restore snapshot bytes** into the snapshot store (S3/simulation store).
4. **Collect anchored batches** from chain index + vault anchor rows.
5. Run **Algorithm A2** rebuild:
   - `rebuildCivicEvidenceFromAnchors({ snapshotStore, anchoredBatches, vaultRecords })`
6. Rebuild **integrity export** pages and verify with `rebuildAsOf(exportNdjson)`.
7. Replay **claim engine** and **measure** batches from anchors (`replayClaimEngineFromAnchors`, `replayMeasure`).
8. Compare **monthly graph snapshot digests** and **verification epoch roots** to anchored values.
9. Rehydrate PostgreSQL from rebuilt canonical JSON (CEG nodes/edges) only after steps 5–8 pass.

## Scenario B — Node restart (vault tip loss)

1. Under chain lock, **`hydrateFromPersisted`** / `reloadFromPersisted` on Evidence Vault.
2. `verifyChain()` — any failure is **stop-the-line** (incident, not auto-repair).
3. Resume appenders only when tip matches the last sealed `recordSha256` in ops logs.

## Scenario C — Dropped EvidenceAnchor transaction

1. `findMissingEvidenceAnchorTransactions` against the chain tx index.
2. For each missing tx, **`planEvidenceAnchorReanchor`**:
   - **Refuse** when `networkState === 'live'` (mainnet).
   - **Refuse** on `ROOT_MISMATCH` — open incident; do not reanchor.
   - Resubmit **identical** `payloadBytesHex` under a new `newTxId`; record `ReanchorRecordV1` in Evidence Vault.
3. Reanchor records are idempotent; duplicate plans return `IDEMPOTENT_ALREADY_RECORDED`.

## Scenario D — Corrupted civic rows / export

1. Run `scanCivicIntegrityExportCorruption` on concatenated export NDJSON.
2. Run `scanEvidenceVaultRecordCorruption` on vault rows.
3. Report every mismatch with record `id` and both digests — **never** rewrite rows in place.
4. Corrections are new compensating vault entries via Kernel-gated workflows only.

## Scenario E — Civic event log replay

1. Event streams are projections; canonical state remains anchored records.
2. After rebuild, `CivicEventLog.replay({ fromSequence: 0n })` must be **byte-identical**
   to the pre-loss envelope canon (`verifyCivicEventLogReplayFromSequenceZero`).
3. Clients resume with `Last-Event-ID` / `fromSequence` per AsyncAPI `sunrey-civic-events-v1`.

## Scenario F — Wave 7 sealed-state key recovery

Privacy-plane blobs (`cip.privacy.sealed_blob.v1`) use hybrid KEM envelopes.

1. Run operator **key recovery ceremony** with held ML-KEM secret share material.
2. `openPrivacyBlob` → verify `blobDigest` unchanged before erasure windows close.
3. Drill path: `runSealedStateKeyRecoveryCeremonyDrill` inside `npm run skyrey:dr-drill`.

## Scenario G — Wave 10 testimony custodian 3-of-5

1. Confirm `testimonyKeyRecoverable` with destroyed share indexes.
2. Combine ≥3 remaining Shamir shares with the Wave 10 custody threshold (3-of-5).
3. Drill destroys shares `{2,4}` on deterministic fixture material.

## Exit criteria

- `npm run skyrey:dr-drill` → `result: PASS` with stable `reportDigest` across replays (ignore `runMetadata.wallClockUtc`).
- `rebuildAsOf` passes on full export at declared `asOf`.
- Monthly graph snapshots and epoch roots match anchored catalog.
- No open `ROOT_MISMATCH` incidents.

## Related

- `docs/runbooks/SUNREY_DISASTER_RECOVERY_MASTER_RUNBOOK.md`
- `packages/civic-integrity/src/assurance/recovery.ts`
- `packages/civic-integrity/src/assurance/reanchor.ts`
- ADR-0053 (CIP), ADR-0057 (Civic API), ADR-0058 (Testimony Vault)