# ReyBeam Research Report (Wave 0 input)

This document is the product research input referenced by ADR-0049 and
ADR-0050. It does not authorize production, live connectivity, or counsel
positions. All customer-value topics remain `legalReviewState:
RESEARCH_REQUIRED`.

## Summary

ReyBeam targets offline person-to-person messaging and deferred money
transfer when devices lack continuous internet. Transports include
proximity links (BLE/NFC/QR chunking) and optional store-and-forward via
relays or **borrowed-link** uplinks from another party's connection.

## Architectural constraints (binding on engineering)

- Transport moves frames; only the Compliance Kernel, Execution Authority,
  and Ledger change regulated financial state.
- Offline packets carry signed intents and transport receipts with explicit
  scopes; transport ACKs are not financial authorization.
- Amounts use integer minor units; no yield or growth-rate semantics.
- Signed objects exceed typical single-frame MTU; fragmentation is mandatory
  for production-shaped profiles.

## Cryptography (research baseline)

- **Now:** Ed25519 device signatures aligned with `packages/security`
  CryptoSuite registry.
- **Later (gated):** ML-DSA-65 signatures and ML-KEM-768 encapsulation
  under profile `reybeam-crypto/2-pq-candidate`, coordinated with SunRey
  post-quantum migration ADRs.

## Packet budget (indicative)

Research assumes ~180–220 byte practical frames on common proximity
transports. Ed25519 adds 64-byte signatures plus headers, so complete
signed settlement intents require multi-frame `FragmentSet` reassembly.
Post-quantum signatures increase frame pressure further.

## Regulatory open items

- Legal classification of offline possession of transfer intents.
- Duties of borrowed-link helpers (carrier vs payment intermediary).
- Corridor enablement remains disabled until counsel and licensing gates
  complete.

Formal architecture decisions: `docs/architecture/adr/ADR-0049-reybeam-architecture.md`
and `docs/architecture/adr/ADR-0050-reybeam-signature-pq-profile.md`.