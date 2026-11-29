# ADR-0047 SFF3 NEXUS decentralized relay fabric

**Engineering status:** ACCEPTED_FOR_ENGINEERING  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Affected subsystem:** SFF3 / NEXUS (`packages/sovereign-financial-fabric/src/nexus/relay-fabric`)  
**Depends on:** ADR-0042, ADR-0043, ADR-0045, ADR-0023 (validator networking — explicitly out of scope)

## Context

SFF3-035 requires independently operable encrypted message transport between authorized economic participants without a single centralized messaging server. Validator P2P on `packages/sunrey-chain` carries consensus and interop headers only; it must not carry private economic message plaintext.

## Threat assumptions

- Relays are semi-honest: they may drop, delay, or duplicate traffic but must not learn application plaintext when clients use end-to-end ciphertext refs.
- Compromised relays must not mutate ledger, custody, Kernel, or chain state (failure isolation per ADR-0045).
- Operator impersonation and replay are in scope; Sybil relay admission is mitigated through canonical identity-backed operator registry and qualification status.

## Technology selection

| Concern | Selection | Rationale |
| --- | --- | --- |
| Peer discovery (production candidate) | libp2p rendezvous + signed service records | Mature ecosystem, MIT/Apache-2.0 compatible |
| Transport (production candidate) | libp2p QUIC/TLS | Aligns with ADR-0023 Quinn direction; no custom wire crypto |
| Message pattern | XMTP-style store-and-forward envelopes | Async mobile/web delivery with expiry |
| Identity binding | `packages/identity` operator refs (wired at integration) | No parallel PKI |
| Application payload | Ciphertext references only | ADR-0042 |
| Implementation on `main` | In-process simulated mesh | CI-safe; no live libp2p sockets |

**Licensing:** libp2p (Apache-2.0 / MIT) acceptable for production candidate; simulation layer has no native relay token or cryptocurrency requirement.

**Maintenance:** Relay protocol version `nexus-relay/1.0.0` is negotiated explicitly; breaking changes require a new capability ID.

## Decision

1. Canonical owner: `packages/sovereign-financial-fabric/src/nexus/relay-fabric`.
2. `RelayEnvelope` carries routing metadata and `ciphertextRef` only.
3. `RelayOperatorRegistry` is the admission source of truth for sandbox and integration wiring.
4. Delivery acknowledgements are transport receipts with `financialAuthorization: false`.
5. Production libp2p bindings remain a future production-candidate layer behind the same ports; this ADR does not enable `LIVE_*` connectivity.

## Non-goals

- No second messaging package (`packages/nexus`, `packages/relayer`).
- No custom cryptographic transport primitives.
- No blockchain availability requirement for ordinary messaging when cached identity attestations remain valid (documented in deployment guide).