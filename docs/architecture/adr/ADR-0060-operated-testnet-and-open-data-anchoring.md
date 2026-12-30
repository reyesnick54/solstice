# ADR-0060 — Operated Testnet-2 and public open-data anchoring

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** IMPLEMENTED (test network)  
**Affected subsystem:** `packages/sunrey-chain` (`node`, `src/world-data`), `services/sunrey-testnet`  
**Extends:** ADR-0048 and ADR-0059 (live capability `world.data.public`)

## Context

The chain had only been run as short rehearsals. Kept running, the seven-validator Testnet-1 configuration
finalized a few blocks and stalled: round timers were shorter than a round, peers rate-limited and banned
one another, there was no block interval, finalized history lived only in memory, and a restarted
validator forgot its votes. Its coin rules were also unsafe to expose. Any key could issue units and
spend another account's balance.

SunRey needs a network that keeps running, carries all three coins, and records real public data, without
any commercial launch.

## Decision

**1. A new network, not a change to the old one.** Testnet-2 is `net_sunrey_testnet_2` /
`chn_sunrey_testnet_2`. Development and Testnet-1 genesis and rules are unchanged.

**2. Authorities are fixed at genesis.** Three separate keys may issue SunRey and MoonRey test units,
anchor data, and anchor civic settlements. Every other actor must sign with the key its address comes
from. The validators and authorities derive their keys from one operator secret, which is never logged or
written to disk.

**3. SkyRey Coin has no issuance key.** It exists only through an anchored civic settlement and the
emission rule, here as everywhere. Its supply is zero until a real settlement is finalized.

**4. Finality survives restarts.** Validators persist locks and votes, keep an append-only log of certified
blocks, catch up from certified blocks, and stop if a finalized block fails to apply.

**5. Open data is anchored, not stored on chain.** Records are normalized with exact decimals, hashed into
a Merkle tree, and one transaction carries the root, the count, the source, the dataset and the licence.
The records and their proofs are served by the read API.

**6. Data never affects a coin.** An anchor carries `coin_effect: NONE`. The coin named on an anchor says
which economy the data describes. Public data measures the world, not a contribution someone made, so
issuing against it would fabricate a contribution.

**7. Source rules.** Official publishers only, no credentials, no personal data, and no source whose terms
forbid commercial use. Supplier and contact details in UK contract notices are dropped before storage.

**8. Shared connectors and a rights gate.** Most public APIs answer in a few shapes: rows, JSON-stat, SDMX,
FDSN text, or a single count. `connectors.ts` has one parser per shape and `publishers.ts` describes each
publisher as configuration. A publisher becomes active only with a named licence. One whose data works but
whose reuse terms are unconfirmed is listed in `AWAITING_RIGHTS`, with no datasets and no allowlisted host, so
it cannot be collected. City portals are asked for monthly totals only, never individual records.

**9. Compiled databases.** Open databases published as files are compiled into
`packages/sunrey-chain/open-databases/`, one folder per coin, and ship with the code. The network records them
once when it first starts. This needs no outside connection, so it does not depend on the live switch. Each file
is pinned by the publisher's commit and a SHA-256, and the manifest lists the Merkle roots a new network anchors,
so anyone can check that the chain holds that edition. Personal names and contact details are not copied.

## Consequences

- One operator runs every validator. This proves the protocol and its recovery, not decentralization.
  Independent operators are required before any claim of decentralization.
- Losing two of seven validators does not stop the chain. Losing three stops it without a fork.
- Losing the operator secret means starting a new network. There is no key rotation yet.
- The network charges no fees. Submission is limited to the operator, which is what prevents spam.
- The node has had no external security audit.
- Licence notes in the catalog are an engineering reading. Counsel must confirm them before commercial use.

## Verification

`packages/sunrey-chain/node/tests/testnet2.rs`, `packages/sunrey-chain/src/world-data/world-data.test.ts`,
`packages/sunrey-chain/src/world-data/connectors.test.ts`,
`packages/sunrey-chain/src/world-data/databases.test.ts`,
`services/sunrey-testnet/src/gateway.test.ts`. Operation: `docs/testnet/TESTNET2_OPERATIONS.md`.
