# Operating SunRey Testnet-2

Testnet-2 is a test network. Its coins have no monetary value. Design: ADR-0060.

One service runs seven validators, collects public open data, anchors it, and serves a read-only API.
State lives on one disk: a directory per validator and `world-data.sqlite`.

## Deploying

`deploy/render/testnet/render.yaml` is its own Render Blueprint, separate from the root `render.yaml`, so merging
code never creates a paid service. Create it once from that path. The container starts as root only to hand
the disk to the service user, and the service refuses to run as root.

## Settings

| Variable | Meaning |
| --- | --- |
| `SUNREY_TESTNET_SECRET` | At least 32 characters. Every network key derives from it. Losing or changing it means a new network. |
| `SUNREY_TESTNET_DATA_DIR` | Disk path. Default `/var/lib/sunrey`. |
| `SUNREY_BLOCK_INTERVAL_MS` | Time between blocks. Default 10000. |
| `SUNREY_TESTNET_LAUNCH_UNITS` | Smallest units of SunRey Coin and MoonRey Coin issued once at launch. Empty issues none. |
| `SUNREY_TESTNET_ALLOWED_ORIGINS` | Websites whose pages may read the API. |
| `SUNREY_LIVE_CAPABILITIES`, `SUNREY_LIVE_AUTHORIZED_BY` | `world.data.public` and the operator's name switch collection on (ADR-0059). |
| `SUNREY_LIVE_KILL_SWITCH` | `world.data.public` switches collection off. The chain keeps running. |

## Public API

`GET` only: `/health`, `/v1/summary`, `/v1/blocks`, `/v1/block?height=`, `/v1/tx?id=`, `/v1/anchors`,
`/v1/anchor?batch=`, `/v1/account?id=`, `/v1/validators`, `/v1/sources`, `/v1/latest?coin=`,
`/v1/observations`, `/v1/proof?id=`. Transactions can only be submitted inside the service.

To check a record: hash its canonical text with the prefix `SUNREY/WORLD/OBS/v1\0`, fold in each step of the
proof with the prefix `SUNREY/WORLD/NODE/v1\0`, and compare the result with the anchor's `merkle_root`.

## Adding a source

1. Read the publisher's terms. They must allow commercial reuse without a key.
2. Add the publisher to `packages/sunrey-chain/src/world-data/publishers.ts` with its licence and a dataset.
3. Add its host to `world.data.public` in `packages/config/src/live-capabilities.ts` and
   `docs/architecture/live-capability-registry.json`. The hosts and the catalog must match exactly.
4. Add a test using a real response from the publisher.

If the terms are unclear, add it to `AWAITING_RIGHTS` instead.

## Compiled databases

27 databases with 659,899 records are in `packages/sunrey-chain/open-databases/`. A new network records them in
148 anchors when it first starts, which takes about 25 minutes at ten-second blocks and 0.8 GB of disk. A
restart does not record them again.

To compile a newer edition, clone the publishers' repositories into one folder, then run
`node --experimental-strip-types packages/sunrey-chain/src/world-data/compile-databases.ts <folder>`.
The network then records only what changed. Read each publisher's licence again first.

## Health and recovery

- `/health` fails when the chain halts or has not advanced for five minutes.
- A stopped validator is restarted and catches up from certified blocks. Five of seven must be running.
- If `/v1/summary` reports `halted`, a finalized block could not be applied. Keep the disk and
  investigate. Do not delete state to clear it.
- Back up the secret and disk snapshots. The chain holds only roots, so `world-data.sqlite` is the only copy
  of the records and proofs.
- Expect about 3 GB of disk per month at ten-second blocks, plus the data at about 1.9 KB a record. The two
  river-gauge feeds bring about 10,000 records a day, or 0.6 GB a month. Check the volume before adding a large feed.
