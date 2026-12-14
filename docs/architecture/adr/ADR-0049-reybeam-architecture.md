# ADR-0049 ReyBeam offline messaging and money-transfer architecture

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** NOT_IMPLEMENTED  
**Affected subsystem:** `packages/reybeam` (domain contracts), integration via canonical owners  
**Depends on:** ADR-0031, ADR-0037, ADR-0042, ADR-0047, ADR-0048  
**Research input:** [`docs/reybeam/REYBEAM_RESEARCH_REPORT.md`](../../reybeam/REYBEAM_RESEARCH_REPORT.md)

## Context

ReyBeam is an offline-first product for person-to-person messaging and
value transfer when continuous internet is unavailable. The ReyBeam
Research Report describes proximity and store-and-forward transports,
device-held drafts, and deferred settlement when a borrower or relay
gains connectivity. SunRey already owns regulated money movement through
the Compliance Kernel, Execution Authority, and Ledger (see
`docs/architecture/constitution.md` and ADR-0037). NEXUS (ADR-0042,
ADR-0047) covers SFF3 encrypted economic negotiation over relay fabric;
ReyBeam is a **product-facing offline channel** that must not become a
second ledger, kernel, mint, or Execution Authority issuer.

Wave 0 authorizes **contracts and scaffolding only**: no live transport,
no account opening, no journal posts, and no change to `ENVIRONMENT` or
`LIVE_*` defaults in `packages/config/src/flags.ts`.

## Decision

### 1. Transport versus authority separation

| Layer | Role | May authorize ledger mutation? |
| --- | --- | --- |
| **Transport** | Move opaque or signed frames between devices (BLE, NFC, QR chunks, borrowed uplink, future relay) | **No** |
| **Domain (`packages/reybeam`)** | Parse and validate ReyBeam packet types, receipt scopes, correlation IDs, and settlement **proposals** | **No** |
| **Integration (services / fabric)** | Materialize `ActionIntent`, submit to Kernel, verify Execution Authority, call `Ledger.postJournal` or payments owners | **Only after Kernel ALLOW** |

Transport adapters live outside `packages/reybeam`. The domain library
does not import `services/*`, does not perform disk/network/database
I/O, and does not import `ExecutionAuthority` or `AuthorityIssuer` from
`packages/permissions`.

Offline-signed ReyBeam objects are **evidence of intent**, not
settlement. A counterparty or relay seeing a valid transport frame must
not infer that fiat or custody state has changed.

### 2. Receipt scopes

ReyBeam distinguishes receipts by what they prove:

| Scope | Proves | `financialAuthorization` | Typical use |
| --- | --- | --- | --- |
| `TRANSPORT_DELIVERY` | A frame reached a recipient device or hop | `false` | ACK/NACK, fragment reassembly complete |
| `TRANSPORT_INTEGRITY` | Payload hash matches signed envelope | `false` | End-to-end integrity over offline link |
| `SETTLEMENT_INTENT` | Sender signed a structured transfer/messaging intent | `false` until Kernel + EA | Draft transfer proposal carried offline |
| `ONLINE_SETTLEMENT` | Canonical owner recorded settlement after Kernel ALLOW | `true` (downstream record only) | Emitted by accounts/payments after posting |

Transport receipts must never be substituted for Execution Authority.
`SETTLEMENT_INTENT` receipts use integer minor units (`packages/money`)
and must not include yield, APY, APR, or growth-rate fields.

**Legal review states** (counsel has not reviewed; production must stay
disabled):

| Topic | `legalReviewState` |
| --- | --- |
| Offline carry of settlement intents | `RESEARCH_REQUIRED` |
| Borrowed-link and third-party relay settlement | `RESEARCH_REQUIRED` |
| Store-and-forward of customer-value payloads | `RESEARCH_REQUIRED` |
| Transport-only receipts vs financial records | `RESEARCH_REQUIRED` |

### 3. Borrowed-link settlement

When a device lacks its own internet path, ReyBeam may use a **borrowed
link**: another party's connectivity to upload sealed settlement bundles
to SunRey integration endpoints.

Rules:

1. The borrower forwards **ciphertext or signed bundle refs** agreed in
   the ReyBeam protocol; the lender does not receive Execution Authority
   from the packet.
2. Settlement completion is observed only when canonical owners accept
   the bundle, the Kernel evaluates the materialized `ActionIntent`, and
   a journal posts under verified Execution Authority.
3. Borrowed-link behavior is `LICENSE_REQUIRED` and inactive in the Live
   Capability Registry until a licence reference is recorded in a
   reviewed change (ADR-0048 pattern).
4. Failure modes (lender drops bundle, replays an old intent, or modifies
   metadata) are handled by idempotency keys, intent expiry, and Evidence
   Vault sealing of Kernel outcomes — not by trusting the transport.

### 4. Canonical owner extension (no forks)

ReyBeam **extends** these owners; it does not replace them:

| Concern | Owner |
| --- | --- |
| Eligibility / compliance | `packages/kernel` |
| Signed mutation capability | `packages/permissions` (Execution Authority) |
| Fiat accounting | `packages/ledger` via `Ledger.postJournal` |
| Tamper-evident outcomes | `packages/evidence` |
| Amounts | `packages/money` (integer minor units) |
| ReyBeam domain types and packet grammar | `packages/reybeam` |

Forbidden: `packages/reybeam-ledger`, `packages/reybeam-kernel`,
`packages/offline-mint`, or any package that posts journals without
going through the canonical ledger API.

### 5. Relationship to NEXUS

ADR-0042 and ADR-0047 govern SFF3 institutional messaging and relay
fabric. ReyBeam may **compose** with relay ports in later waves, but
ReyBeam customer product flows are owned by `packages/reybeam` contracts.
NEXUS `RelayEnvelope.ciphertextRef` patterns remain valid for
institutional traffic; ReyBeam defines its own envelope types for
consumer offline product semantics.

## Consequences

- Engineering may add `packages/reybeam` with pure types, validators, and
  simulators in Wave 0+ without enabling live capabilities.
- Kernel refusals on materialized intents remain first-class; integration
  must not catch and proceed.
- Production activation stays `NOT_ALLOWED` until engineering acceptance,
  counsel/regulatory gates, and explicit live capability authorization
  exist outside this ADR.

## Non-goals (Wave 0)

- No transport implementation, BLE/NFC drivers, or network `fetch`.
- No `openAccount`, `Ledger.postJournal`, or custody movement from ReyBeam
  package code.
- No change to compile-time `LIVE_*` flags or `ENVIRONMENT`.

## Open questions

- Corridor-specific treatment of offline intent possession (see research
  report regulatory section).
- Whether borrowed-link lenders are payment agents or mere carriers under
  applicable law (`legalReviewState: RESEARCH_REQUIRED`).

This ADR is not `CONFIRMED_BY_COUNSEL`.