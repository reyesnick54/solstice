# ADR-0054 SkyRey and Civic Integrity Protocol open-source component selection

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** NOT_IMPLEMENTED (Wave 0 — selection only; no dependencies added)  
**Affected subsystem:** `packages/sunrey-chain` (CIP, testimony vault, native-asset owner), `packages/sunrey-exchange` (future listing), `packages/security` (PQ reuse)  
**Depends on:** ADR-0009, ADR-0024, ADR-0025, ADR-0026, ADR-0030  
**`legalReviewState`:** `RESEARCH_REQUIRED` for SkyRey issuance, blind vouchers, and institutional verification rewards

## Context

SkyRey Coin is the third protocol-native coin on SunRey Chain, earned for
verification work on **public institutional records** under the Civic Integrity
Protocol (CIP). Wave 0 authorizes governance, contracts, and scaffolding only:
no chain state, emission, transfer, Exchange listing, or live connectors.

Before any SkyRey dependency is added to the monorepo, this ADR pins every
planned open-source component with exact version, SPDX licence (read from
upstream licence files), maintenance posture, audit status, and fallback.
Choices respect the seven CIP invariants (I1–I7), especially:

- I1 — no coin amount, emission, reward, fee, price, or listed instrument may
  reference civic scores or lens outputs.
- I3 — no link between a person's identity and verification ballots or rewards.
- I5 — AI proposes; only the verification gate changes claim status.

**Dependency policy for this wave:** zero new `package.json` / `Cargo.toml`
entries. Later waves add only the pins recorded here, with CI test vectors for
every cryptographic dependency.

**Licence policy:** no copyleft licence in packages that ship in the node or
customer app without a separate human decision. Permissive licences only
(MIT, Apache-2.0, BSD-3-Clause, ISC) for planned SkyRey crypto stacks.

## Decision

### Component register

| # | Need | Chosen component | Exact pin | SPDX licence (upstream) | Maintenance | Audit | Fallback |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Bridging / scoring **method reference** (X Community Notes) | [twitter/communitynotes](https://github.com/twitter/communitynotes) | Git `2fd4b7f37488c465577aada358382dd04d79fcbd` (2025-11-03 clone) | **Apache-2.0** (`LICENSE` header: Apache License Version 2.0) | Active public repo; algorithm docs in-tree | no public audit | In-house write-up of matrix-factorization steps from published Community Notes methodology papers; no upstream code import |
| 2 | BBS+ anonymous credentials (Rust) | **zkryptium** | `=0.9.0` (crates.io) | **Apache-2.0** (`LICENSE` at [Cybersecurity-LINKS/zkryptium](https://github.com/Cybersecurity-LINKS/zkryptium) `1f48712f…`) | Maintained; BBS draft-10, blind BBS, nym / per-verifier linkability features | no public audit | `bbs_plus` `=0.25.0` (Dock [docknetwork/crypto](https://github.com/docknetwork/crypto), Apache-2.0) |
| 3 | BBS (TypeScript / WASM clients) | **@digitalbazaar/bbs-signatures** | `3.1.0` (npm) | **BSD-3-Clause** (npm registry `license` field; upstream ISC/BSD-style in package) | Maintained (Digital Bazaar); WASM builds for browsers | no public audit | `@mattrglobal/bbs-signatures` `2.0.0` (Apache-2.0, npm tarball `LICENSE`) |
| 3b | BBS specification cross-check (not a runtime dep) | **microsoft/bbs-node-reference** | Git `e43cce1d7c3174889dde33df9a1d2a6ba135bb52` | **MIT** (`LICENSE`: MIT License, Copyright (c) Microsoft Corporation) | Reference-only; unmaintained as product | no public audit | IETF CFRG BBS draft text + zkryptium / Digital Bazaar test vectors |
| 4 | Post-quantum (reuse security plane) | **@noble/post-quantum** (existing) | `0.5.4` — already in `packages/security/package.json` | **MIT** (npm / upstream Paul Miller) | Actively maintained; monorepo already standardized on 0.5.4 | no public audit; repo documents review practices | Monorepo-wide upgrade only via ADR-0025 process; **no SkyRey-only fork** |
| 5 | Blind reward vouchers | **Blind BBS** via **zkryptium** `bbsplus_blind` | same crate pin `=0.9.0` | **Apache-2.0** | Same as row 2 | no public audit | `@cloudflare/blindrsa-ts` `0.4.6` (Apache-2.0, RFC 9474 RSA blind) |
| 6 | Shamir secret sharing (testimony vault) | **secret_sharing_and_dkg** | `=0.16.0` (crates.io) | **Apache-2.0** ([docknetwork/crypto](https://github.com/docknetwork/crypto) `LICENSE`) | Maintained with Dock crypto stack; Shamir / Feldman / PVSS modules | no public audit | `sharks` `=0.5.0` (MIT OR Apache-2.0, Shamir-only) |
| 7 | Differential privacy (off consensus) | **OpenDP** Rust crate **opendp** | `=0.17.0` (target pin when added) | **MIT** (`LICENSE` at [opendp/opendp](https://github.com/opendp/opendp) v0.17.0 tag) | Harvard / OpenDP project; active releases | no public audit | Batch export to isolated **opendp-py** `0.17.x` worker over typed IPC (never inside validators) |
| 8 | Hashing and signatures (reuse) | **sha2** `=0.10.8`, **ed25519-dalek** `=2.1.1` (workspace), `packages/security` SHA-256 + Ed25519 providers, `packages/sunrey-chain/src/hash.ts` + `CryptoPolicy` | existing pins — no new crates | **MIT** / **Apache-2.0** per upstream | Monorepo canonical | no public audit | None — forbidden to introduce parallel hash or signature formats |
| 9 | Fixed point (consensus math) | **Native `bigint` (TypeScript)** and **`i128` (Rust)** | no dependency | N/A | N/A | N/A | Q32.32 hand-rolled only if manifest already permits; prefer integers |
| 10 | API contracts | **OpenAPI 3.1**, **AsyncAPI 3**, **JSON Schema**; repo validators | **OpenAPI:** existing `api/*.openapi.yaml` at `openapi: 3.1.0` (e.g. `api/sunrey-chain-v1.openapi.yaml`). **AsyncAPI:** contract version 3 when SkyRey event specs land under `api/`. **JSON Schema:** documents validated via `scripts/check-json-integrity.mjs` (`parseJsonStrict`). **YAML:** `yaml@2.9.0` (resolved lockfile pin for `scripts/check-yaml-integrity.mjs`). **OpenAPI lint:** `scripts/check-api-specs.mjs` (structure, `$ref`, operationId, secret scan) | **ISC** (`yaml`); other tooling is in-repo | Existing CI scripts | N/A | Add `ajv` / `@asyncapi/parser` only via separate ADR if strict schema validation beyond today’s scripts is required |

### Rationale highlights

**Community Notes (row 1):** SkyRey reimplements the scorer in deterministic
fixed point (Q32.32 / integer lanes). **No Python from Community Notes runs in
SunRey** — upstream is a methodology and parameter reference only, aligned with
I1 (no opaque ML dependency in consensus).

**zkryptium over bbs_plus (row 2):** Both are Apache-2.0. zkryptium targets
BBS **draft-10**, ships **blind BBS** and **per-verifier linkability** needed
for I3-style unlinkability between ballots and payouts. `bbs_plus` remains the
fallback for threshold-BBS+ should linkability APIs prove insufficient.

**@digitalbazaar/bbs-signatures over @mattrglobal/bbs-signatures (row 3):**
Both implement BBS for W3C-style credentials. Digital Bazaar `3.1.0` is
BSD-3-Clause, receives maintenance updates, and matches the Rust draft-10
direction. MATTR `2.0.0` (Apache-2.0) stays documented as fallback. Microsoft
`bbs-node-reference` is **not** a runtime dependency — specification cross-check
only.

**@noble/post-quantum (row 4):** Reuse `packages/security` pin `0.5.4` (see
`packages/security/package.json`). That release already exports
`ml_kem768_x25519` via `@noble/post-quantum/hybrid.js` for future hybrid KEM
needs. **SkyRey does not require a monorepo upgrade to 0.8.0** in Wave 0; any
bump is a repo-wide ADR-0025 / security decision, not SkyRey-only.

**Blind vouchers (row 5):** **Blind BBS** via zkryptium keeps voucher and
credential cryptography on one audited-in-CI vector set. RFC 9474 RSA blind
(`@cloudflare/blindrsa-ts@0.4.6`, Apache-2.0) is the fallback if counsel or
interoperability requires RSA-blind semantics.

**Shamir (row 6):** `secret_sharing_and_dkg` matches testimony-vault VSS needs
and shares a maintainer with the BBS fallback crate.

**OpenDP (row 7):** Differential privacy runs only in **offline analytics /
research jobs** (operator-controlled), never in consensus, gate, emission, or
settlement paths. Invocation pattern: Rust services call `opendp` transforms on
exported aggregate tables with fixed privacy budget parameters recorded in
evidence — not on per-ballot rows tied to people.

### Test vectors in CI (future waves)

When dependencies are added, CI must execute published vectors:

| Dependency | Vector source |
| --- | --- |
| zkryptium | Crate / repo BBS and Blind BBS fixtures; extend `packages/security`-style vector harness |
| @digitalbazaar/bbs-signatures | W3C / MATTR-derived vectors in package tests, imported into `packages/sunrey-chain` or `packages/security` tests |
| @noble/post-quantum | Existing `packages/security/src/pq-official-vectors.json` pattern |
| @cloudflare/blindrsa-ts (fallback) | RFC 9474 and package test vectors |
| secret_sharing_and_dkg | Crate unit tests ported as round-trip fixtures |
| sha2 / ed25519-dalek | Existing chain + security tests |

### Live / production gates

SkyRey mainnet issuance and real-money SkyRey trading remain
`LICENSE_REQUIRED` and inactive in the Live Capability Registry. This ADR
does not change `ENVIRONMENT`, any `LIVE_*` flag, or production activation.

## Alternatives considered

- **Dock `bbs_plus` as primary Rust BBS:** Mature BBS+, but weaker fit for draft-10 blind/nym requirements without extra glue code.
- **@mattrglobal/bbs-signatures as primary WASM:** Valid Apache-2.0 choice; MATTR package is in maintenance-only mode relative to Digital Bazaar’s BBS line.
- **@cloudflare/blindrsa-ts for vouchers:** Strong RFC 9474 story, but splits voucher crypto from BBS credential stack.
- **OpenDP Python only:** Acceptable for research cells; Rust `opendp` preferred for typed ports adjacent to chain services.
- **Third-party Community Notes Python service:** Rejected — violates deterministic reimplementation and I5/I6.

## Why rejected

See table fallbacks and “Alternatives considered”. Parallel chains, mints,
ledger, Kernel, Exchange, or Evidence Vault reimplementation remain forbidden
under AGENTS.md.

## Security implications

- Cryptographic dependencies are pinned exactly; upgrades require ADR amendment.
- No `Math.random` or floating point in scorer, gate, emission, or voucher paths.
- BBS linkability and blind issuance must be tested for cross-verifier unlinkability regressions (I3).
- Testimony Shamir shares must never be persisted with voter identity in one row (I3).

## Compliance implications

`legalReviewState: RESEARCH_REQUIRED` for all SkyRey regulatory surfaces.
Institutional subjects only (I2). No political opinion storage (hard rule).

## Operability implications

OpenDP and DP jobs run out-of-band with budget logging. Community Notes
parameters versioned in append-only config (I6).

## Migration implications

None in Wave 0. Future waves add `THIRD_PARTY_NOTICES` entries from “planned”
to active when code imports land.

## Unresolved questions

1. Whether testimony vault uses Feldman VSS, PVSS, or plain Shamir split
   (implementation wave).
2. Counsel review of blind BBS vouchers vs RSA blind for jurisdiction-specific
   e-money rules.
3. AsyncAPI 3 spec filenames for CIP domain events (contract wave).

## Status

**ACCEPTED_FOR_ENGINEERING** for simulation and testnet scaffolding. Component
pins are binding for dependency adds. Numbers **0052** and **0053** remain
reserved; this record is **ADR-0054**.

## Amendment (Wave 7, ADR-0055)

| Need | Component | Version | Licence | Use |
| --- | --- | --- | --- | --- |
| RFC 9474 voucher verification in consensus (Rust) | **rsa** (RustCrypto) | `=0.9.8` | MIT OR Apache-2.0 | RSASSA-PSS (SHA-384) verification only, in `crates/native-assets/src/voucher_signature.rs`. RUSTSEC-2023-0071 (Marvin) affects private-key operations, which consensus never performs |
| RFC 9474 blind signing and verification (TypeScript) | **@cloudflare/blindrsa-ts** (row 5 fallback, now primary for tokens and vouchers) | `0.4.6` | Apache-2.0 | `packages/security/src/blind-rsa` |
