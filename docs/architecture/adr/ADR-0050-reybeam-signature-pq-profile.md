# ADR-0050 ReyBeam signature and post-quantum profile

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** NOT_IMPLEMENTED  
**Affected subsystem:** `packages/reybeam` (signing profiles), `packages/security` (CryptoSuite alignment)  
**Depends on:** ADR-0009, ADR-0024, ADR-0025, ADR-0044, ADR-0049  
**Research input:** [`docs/reybeam/REYBEAM_RESEARCH_REPORT.md`](../../reybeam/REYBEAM_RESEARCH_REPORT.md)

## Context

ReyBeam packets move over bandwidth-constrained offline links (typical
effective payloads in the low hundreds of bytes per frame in the research
report). Every signed object must fit within a **packet budget** or be
**fragmented** with an explicit reassembly contract (ADR-0049 receipt
scopes). SunRey cryptographic agility lives in `packages/security` and
blockchain ADRs (ADR-0024, ADR-0025); SFF3 NEXUS inherits the same suites
(ADR-0044). ReyBeam must define a **product profile** without creating a
parallel crypto owner or embedding raw keys in domain types.

Wave 0 defines profiles and metadata only; no production PQ activation.

## Decision

### 1. Classical device keys (now)

For simulation and first engineering waves:

| Use | Algorithm | Suite binding |
| --- | --- | --- |
| Device authentication / envelope signatures | Ed25519 | `packages/security` CryptoSuite registry (ADR-0009, ADR-0024) |
| Payload integrity | SHA-256 content hash | Canonical evidence hashing |
| Optional encrypted payloads | AES-256-GCM (keys via `KeyProvider`) | ADR-0009 |

Device keys are **long-lived offline identities** distinct from short-lived
Execution Authority. Signing a ReyBeam `SETTLEMENT_INTENT` proves device
intent, not permission to mutate ledger state.

`legalReviewState` for offline device-bound signatures on transfer intents:
`RESEARCH_REQUIRED`.

### 2. Post-quantum profile (gated, not active)

ReyBeam reserves a **PQ profile** for a future coordinated migration with
SunRey chain/SFF3 rehearsal (ADR-0025, ADR-0044):

| Parameter | Value | Status |
| --- | --- | --- |
| Signature | ML-DSA-65 (FIPS 204 module-lattice) | `ENGINEERING_GATED` — not production |
| Key encapsulation (optional E2E) | ML-KEM-768 | `ENGINEERING_GATED` — not production |
| Profile ID | `reybeam-crypto/2-pq-candidate` | Declared only; not default |

Activation requires: human acceptance of ADR-0025 migration stage, updated
CryptoSuite IDs in `packages/security`, and regression of packet-budget
math below. Until then, PQ algorithm IDs may appear in types and fixtures
only; live adapters must not negotiate PQ on customer-value paths.

`legalReviewState` for PQ-signed offline customer-value intents:
`RESEARCH_REQUIRED`.

### 3. Packet budget and fragmentation

Signed objects that exceed one physical frame **must** use fragmentation;
single-frame overflow is forbidden for production-shaped validators.

1. **Budget declaration:** Each transport profile declares `maxFrameBytes`
   and `maxSignedObjectBytes` (signature + signed payload + headers).
2. **Classical default (research baseline):** assume ~180–220 byte practical
   MTU on common proximity transports; Ed25519 signatures (64 bytes) plus
   minimal headers consume most of a single frame — **a complete signed
   settlement intent does not fit one frame** and requires `FragmentSet`.
3. **FragmentSet:** Each fragment carries `objectId`, `fragmentIndex`,
   `fragmentCount`, `payloadSlice`, and a **fragment authenticator**
   (HMAC-SHA256 or signature over canonical fragment bytes). Reassembly
   yields the signed object verified **once** on the complete bytestring.
4. **PQ consequence:** ML-DSA-65 signatures are substantially larger than
   Ed25519; when the PQ profile is enabled, assume **multi-frame signatures**
   even for minimal intents unless the research report's transport MTU
   increases. PQ profile activation must ship updated budget tables and
   fragment limits together — never algorithm swap without budget revision.

Transport `TRANSPORT_DELIVERY` receipts (ADR-0049) apply per fragment;
financial meaning attaches only after full reassembly and cryptographic
verification.

### 4. Non-goals

- No new top-level `packages/pqc-reybeam` or second CryptoSuite registry.
- No `CONFIRMED_BY_COUNSEL` claims for PQ or offline signing.
- No live PQ negotiation in Wave 0 code paths.

## Consequences

- ReyBeam validators in `packages/reybeam` must reject oversize signed blobs
  for a declared transport profile instead of silently truncating.
- Security team owns algorithm IDs; ReyBeam owns profile IDs and budget
  tables that reference those IDs.
- Tests use injected keys and simulators only; no real HSM or network calls.

## Open questions

- Hybrid classical+PQ signature bundling vs staged cutover (align with ADR-0025).
- Minimum MTU guarantees per shipped transport (hardware matrix in research
  report).

This ADR is not `CONFIRMED_BY_COUNSEL`.