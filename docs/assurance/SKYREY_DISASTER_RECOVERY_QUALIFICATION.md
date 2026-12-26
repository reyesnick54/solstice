# SkyRey civic disaster recovery qualification (P11.5)

- Program: `SKYREY_WAVE11_CIVIC_DR`
- Marker: `SKYREY_CIVIC_DR_QUALIFIED`
- Tier: `simulation_fixture`
- Git SHA: `3b20b34cbe410e13e236c246279d5710372b9b7b`
- Evaluated at (excluded from backup digests): `2026-12-26T06:49:56.945Z`

## Engineering RPO / RTO

| Field | Value |
| --- | --- |
| RPO (ms) | 0 |
| RTO (ms) | 0 |
| Disclaimer | Engineering harness only. Not contractual production RPO/RTO. |

## Harness steps

| Step | Result | Detail |
| --- | --- | --- |
| integrity_fixture_catalog | PASS | seed=civic.claim_engine.batch.wave5-fixture-seed-v1 |
| ceg_graph_snapshot | PASS | nodes=16 edges=4 digest=df6425fd92572d90b4941542bd92e6fc8c27a479ecaa9be01417511970f6fbde |
| integrity_export_manifest | PASS | records=40 manifest=b00d2d587239c9fa39204c6c65b60a0c2389dc07e71be4c3c61a94101d4dae52 |
| evidence_vault_checkpoint | PASS | records=12 |
| privacy_sealed_blob_roundtrip | PASS | blobDigest=2a7ecb6d2c256d03e3379929b9d49579411ecce89b8883ef4fbcac05886b89d3 |
| testimony_shamir_recovery | PASS | fb674fe29439e27a4c9686f0f476211a0621f3ff07a625ef444349ad519d25d5 |
| canonical_backup_digest | PASS | 1ead7f567e67eab9f9f7b602bd9ef608e53fc60c66f135e4bfef2d5220829b58 |
| destructive_state_clear | PASS | wiped in-memory vault |
| restore_from_backup | PASS | records=12 |
| post_restore_digest_match | PASS | graph_snapshot_digest:true,export_manifest_digest:true |
| evidence_chain_verify | PASS | length=12 |

## Post-restore proofs

| Proof | Result | Detail |
| --- | --- | --- |
| graph_snapshot_digest | PASS | df6425fd92572d90b4941542bd92e6fc8c27a479ecaa9be01417511970f6fbde |
| export_manifest_digest | PASS | b00d2d587239c9fa39204c6c65b60a0c2389dc07e71be4c3c61a94101d4dae52 |

## Backup digest

`1ead7f567e67eab9f9f7b602bd9ef608e53fc60c66f135e4bfef2d5220829b58`

## Deterministic report body (for diffing)

```json
8b9d3f97128305a893e3e5cd8660a04efc22a0510e8b8025fb8199284f3d2949
```

