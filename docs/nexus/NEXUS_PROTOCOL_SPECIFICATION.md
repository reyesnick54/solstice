# NEXUS Protocol Specification

**Specification version:** `sunrey.nexus.protocol.v1.0.0-rc1`  
**Release chunk:** SFF3-048 (Release Candidate)  
**Environment:** simulation only — production execution disabled

## 1. Identity model

NEXUS identities extend SunRey Sovereign Economic Identity (SEI, SFF3-034) in `packages/identity/src/nexus`. Communication credentials are distinct from financial signing keys. Device enrollment, rotation, and revocation are scoped to messaging and EMP envelopes.

## 2. Credential lifecycle

Portable communication credentials are issued and verified through SEI APIs. Relays validate operator and participant credentials via the relay identity port without access to wallet or Execution Authority material.

## 3. Relay transport

Store-and-forward relay envelopes (`nexus-relay/1.0.0`) carry ciphertext references only. Three independent relay fixtures are provided for sandbox qualification; geographic distribution is simulated in-process.

## 4. Message envelopes

| Layer | Version | Owner |
|-------|---------|-------|
| Application plaintext | — | Endpoints only (E2E) |
| MLS-shaped group epoch | `sunrey.nexus.messaging.simulation.v1` | SFF3-036 |
| Economic Message Protocol (EMP) | `sunrey.sff3.emp.v1` | SFF3-039 |
| Proof of Economic Intent (PEI) | PEI schema in SFF3-040 | SFF3-040 |

## 5. End-to-end encryption

Cipher suite `SUNREY_NEXUS_MLS_SIMULATION_V1` uses AEAD with epoch-derived keys. Relays refuse decrypt attempts. Plaintext fallback is forbidden.

## 6. Conversation membership

Group state, proposals, and epoch commits are managed by `NexusMlsMessagingEngine`. Helios agents require explicit grants for plaintext processing.

## 7. Message replication

Encrypted message objects replicate across qualified relays (SFF3-038) with availability manifests, retention classes, and partition recovery simulation.

## 8. Retention

Retention policy refs bind on EMP and replication objects (`nexus-replication-default-v1`, short-lived vs financial evidence classes).

## 9. Economic message schemas

Registered types include `TEXT_MESSAGE`, `PAYMENT_REQUEST`, `PRODUCTIVE_CAPACITY_OFFER`, `CONTRACT_OFFER`, `SETTLEMENT_CERTIFICATE`, and related EMP types in the economic message type registry.

## 10. Proof of Economic Intent

PEI commits to economic terms and audience binding. PEI is explicitly not Execution Authority.

## 11. Commercial agreements

Contract offer / counteroffer chains reference prior `messageId` values for non-repudiation of negotiation sequence.

## 12. Economic receipts

Settlement receipt EMP messages bind to ATLAS certificate digests without posting ledger journals from NEXUS.

## 13. Agent negotiation

Agent-proposed economic messages translate to **candidate** ActionIntents only. Kernel ALLOW may issue Execution Authority outside NEXUS.

## 14. Machine communication

Productive capacity offers use `facility_hour` metering vocabulary and delivery evidence requirement refs.

## 15. Productive capacity reservation

Reservation state is carried in EMP lifecycle and ESC simulation bindings after Kernel-gated approval.

## 16. Delivery verification

Delivery evidence requirements are declared on capacity offers; verification does not bypass Kernel or custody controls.

## Financial authorization boundary

NEXUS may communicate economic intent and negotiate terms. It may not post journals, issue Execution Authority, mint assets, or flip `LIVE_*` flags. SDK surfaces expose validation and candidate translation only.

## HTTP API

Sovereign Inbox HTTP contract: `api/sunrey-nexus-sovereign-inbox-v1.openapi.yaml` (orchestration via `services/api`).

## Protocol version governance

Minimum supported versions and downgrade refusal are enforced by `negotiateNexusProtocolVersion` in the infrastructure release candidate package.