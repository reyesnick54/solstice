# ReyBeam threat model and abuse-case catalog

**Status:** Engineering pre-audit (simulation posture on `main`). Not external workshop sign-off.  
**Scope:** `packages/reybeam` Waves 0–5 — offline messaging and deferred transfer **observation**; settlement remains `ActionIntent` → Compliance Kernel → signed Execution Authority → `Ledger.postJournal` outside this package.  
**Method:** STRIDE per trust boundary, mapped to domain controls and executable tests (`file:line`).  
**Related:** [ADR-0049](../architecture/adr/ADR-0049-reybeam-architecture.md), [ADR-0050](../architecture/adr/ADR-0050-reybeam-signature-pq-profile.md), [ADR-0051](../architecture/adr/ADR-0051-reybeam-device-custody-pq-hsm-provider.md), [ReyBeam engineering handbook](../reybeam/ENGINEERING_HANDBOOK.md), [gateway contract](../reybeam/GATEWAY_AND_OPERATIONS.md).

## Assets

| ID | Asset | Owner on `main` |
| --- | --- | --- |
| A-1 | Device signing material (intent, not Execution Authority) | ADR-0051 (deferred); simulation keys in tests only |
| A-2 | Sealed message / transfer payloads (COSE or opaque sealed blobs) | `packages/reybeam` object + codec |
| A-3 | `object_key` + `envelope_digest` identity | `packages/reybeam/src/object/envelope-identity.ts` |
| A-4 | Immutable application economic terms | `packages/reybeam/src/application/application-object.ts` |
| A-5 | Durable inbox / dedup / quarantine state | `packages/reybeam/src/durable/*`; persistence adapters |
| A-6 | Scoped non-financial vs financial receipts | `packages/reybeam/src/receipt/scoped-receipt.ts` |
| A-7 | Gateway session + agent capability tokens | `packages/reybeam/src/gateway/*` |
| A-8 | Sovereign Cell residency metadata | `packages/reybeam/src/messaging/federation.ts` |
| A-9 | Global control-plane routing snapshots (digests only) | `packages/reybeam/src/messaging/federation.ts` |
| A-10 | Evidence Vault seals (durable + ops) | `packages/evidence`; ReyBeam durable/ops ports |
| A-11 | Ledger balances (online settlement) | `packages/ledger` via `services/accounts` — **not** in `packages/reybeam` |

## Actors

| Class | Capability | Notes |
| --- | --- | --- |
| Legitimate user | Creates objects on device; approves senders | Device keys sign intent only |
| Malicious peer | Sends crafted frames / messages | Untrusted at every boundary |
| Participating relay | Store-and-forward with consent | Opaque ciphertext + digest routing |
| Malicious relay | Drops, replays, or observes metadata | No ledger access in domain model |
| Sovereign Cell operator | Holds cell inbox per residency policy | Federation simulation |
| Global plane observer | Sees cross-cell **metadata** records | Must not see plaintext |
| Gateway integrator | AuthN, rate limits, orchestration | Thin transport; no journal posts |
| Compromised agent / automation | Proposal-only elsewhere | Cannot flip ReyBeam kill switches |
| Platform insider | Ops kill switches, evidence export | Human-operator actor kinds only (simulation) |

## Trust boundaries and data flow

Boundaries (TB):

1. **TB-DEV** — ReyBeam application process ↔ device signing surface (secure element / SE proxy per ADR-0051; software simulation on `main`).
2. **TB-REL** — User device ↔ mesh relay / borrowed-link helper (BLE/NFC/QR simulation).
3. **TB-CELL** — Sovereign Cell ingress ↔ peer cell egress (residency + partition policy).
4. **TB-GCP** — Cells ↔ global control plane (routing metadata only).
5. **TB-GW** — Mobile/BFF client ↔ ReyBeam gateway admission (SunRey Identity session + capability token).

```mermaid
flowchart LR
  subgraph TB_DEV["TB-DEV: app ↔ signing surface"]
    App[ReyBeam app]
    Sign[Device signing / SE]
    App --> Sign
  end

  subgraph TB_REL["TB-REL: device ↔ relay"]
    Relay[Participating relay]
    App -->|opaque frame| Relay
    Relay -->|store-and-forward| App
  end

  subgraph TB_CELL["TB-CELL: Sovereign Cell"]
    CellA[Cell A inbox]
    CellB[Cell B inbox]
    Relay --> CellA
    CellA -->|federation| CellB
  end

  subgraph TB_GCP["TB-GCP: global control plane"]
    Plane[Metadata records digest refs only]
    CellA --> Plane
    CellB --> Plane
  end

  subgraph TB_GW["TB-GW: gateway"]
    GW[Gateway admission]
    CellB --> GW
    GW --> KernelPath["Kernel → EA → ledger outside reybeam"]
  end
```

Money never moves at TB-REL, TB-CELL, TB-GCP, or TB-GW domain layers; transfer payloads are evidence for later Kernel evaluation (`packages/reybeam/src/settlement/wave2-path.ts`).

## STRIDE threat catalog (by boundary)

Convention: **RB-`<boundary>`-`<STRIDE initial>`** — one primary threat per STRIDE category per boundary. **Control** names the enforcing module or invariant. **Test** cites the executable check. **Residual** is explicit pre-audit exposure.

### TB-DEV — application ↔ device signing surface

| ID | STRIDE | Threat | Control | Test | Residual risk |
| --- | --- | --- | --- | --- | --- |
| RB-DEV-S | Spoofing | Attacker presents a transfer object bound to another user's `origin_identity` without device authentication | `parseReyBeamApplicationObject` requires `application_authentication`; envelope identity binds `originIdentity` + `objectId` | `packages/reybeam/src/object/validate.test.ts:55-64` | Production SE/HSM binding not selected (ADR-0051 open); simulation digests are not hardware-backed |
| RB-DEV-T | Tampering | Malware or replay mutates `economic_terms`, `recipient_authority`, or lifetime after object creation | `ImmutableApplicationObject` frozen at creation; transit patches disjoint from immutable binding (`transport-attempt.ts`) | `packages/reybeam/src/transport/transport-attempt.test.ts:28-105` | OS-level memory scraping outside ReyBeam domain scope |
| RB-DEV-R | Repudiation | User denies creating an offline intent | Durable accept seals `reybeam:object.accepted` via Evidence Vault port | `packages/reybeam/src/durable/durable-evidence.test.ts:33-40` | Vault integrity attestation is platform-wide, not ReyBeam-specific |
| RB-DEV-I | Information disclosure | Debugger or co-process reads sealing keys or plaintext before COSE seal | Messaging uses sealed opaque payloads; object wire rejects undeclared critical fields | `packages/reybeam/src/object/validate.test.ts:80-91` | ADR-0051 custody model not enforced in hardware on `main` |
| RB-DEV-D | Denial of service | Adversary exhausts local durable accept queue | Lifetime gate rejects expired accepts; atomic accept transaction fails closed on partial writes | `packages/reybeam/src/durable/lifetime.test.ts:45-51` | Device storage exhaustion not modeled in domain tests |
| RB-DEV-E | Elevation of privilege | Compromised app issues Execution Authority or posts journals locally | Package boundary forbids `@solstice/permissions`, `postJournal`, `AuthorityIssuer`, `services/` | `packages/reybeam/src/architecture-guards.test.ts:27-38`; `tools/architectural-linter/src/reybeam-guards.test.ts:13-14` | Integration services must repeat guards; domain tests do not replace Kernel gating CI |

### TB-REL — device ↔ relay

| ID | STRIDE | Threat | Control | Test | Residual risk |
| --- | --- | --- | --- | --- | --- |
| RB-REL-S | Spoofing | Non-participant pretends to be a participating relay node | `participationGate` / `evaluateRelayPolicy` requires `reybeam_participant` + relay consent | `packages/reybeam/src/transport/relay-policy.test.ts:110-118` | Live BLE identity binding not active (`LICENSE_REQUIRED`) |
| RB-REL-T | Tampering | Relay rewrites amount, recipient, or TTL while forwarding | `applyTransitObservation` cannot touch immutable binding; mesh relay preserves `envelope_digest` | `packages/reybeam/src/transport/transport-relay-frame.test.ts:21-37`; `transport-attempt.test.ts:28-105` | Malicious **device** can still craft bad objects at origin (handled at Kernel) |
| RB-REL-R | Repudiation | Relay denies custody after store-and-forward | Scoped transport receipts; transport issuers cannot assert `SETTLED` | `packages/reybeam/src/receipt/scoped-receipt.invariants.test.ts:41-56` | No global relay accountability ledger on `main` |
| RB-REL-I | Information disclosure | Relay decrypts message bodies | Relay policy uses opaque `sealed_ciphertext` + digest; no COSE decode in relay policy | `packages/reybeam/src/transport/relay-policy.test.ts:121-139` | Ciphertext metadata (size, timing) still leaks |
| RB-REL-D | Denial of service | Unlimited hop amplification or forwarding | Hop delegation decrement; `HOP_LIMIT_EXCEEDED` / `REYBEAM_RELAY_HOP_LIMIT` | `packages/reybeam/src/transport/relay-policy.test.ts:86-93`; `transport-relay-frame.test.ts:21-37` | RF jamming / radio DoS out of scope for domain package |
| RB-REL-E | Elevation of privilege | Relay marks transfer as financially settled | Transport issuer scope mismatch; financial scopes require FINANCIAL issuer kind | `scoped-receipt.invariants.test.ts:41-56`; Wave 4 gate blocks plaintext at relay | Integrator mistakenly mapping transport receipt → journal remains an integration risk |

### TB-CELL — Sovereign Cell federation

| ID | STRIDE | Threat | Control | Test | Residual risk |
| --- | --- | --- | --- | --- | --- |
| RB-CELL-S | Spoofing | Unapproved peer cell injects delivery | `approved_peer_cells` + `SimSovereignCellFederation.forward` peer checks | `packages/reybeam/src/messaging/federation.test.ts:142-164` | Production cell attestation not implemented |
| RB-CELL-T | Tampering | Message held in jurisdiction violating `data_residency_label` | `evaluateResidencyHold` / forward transit policies | `federation.test.ts:192-239` | Legal classification of offline possession still open (handbook open questions) |
| RB-CELL-R | Repudiation | Cell operator denies cross-partition queue | Control plane records `disposition_hint` + partition refs | `federation.test.ts:242-266` | External audit of cell logs not in package |
| RB-CELL-I | Information disclosure | Cell persists recoverable plaintext against policy | Application objects carry sealed payloads; federation tests use COSE fixtures | `federation.test.ts:26-44`, `166-190` | DB encryption at rest is persistence-layer concern |
| RB-CELL-D | Denial of service | Cross-partition queue flooding | International partition queues without auto-delivery; messaging abuse throttles at participant | `federation.test.ts:242-266`; `messaging/abuse-controls.test.ts:76-102` | Cell-wide rate limits not differentiated per tenant in domain |
| RB-CELL-E | Elevation of privilege | Cell bypasses Kernel path for settlement | `validateWave2SettlementAttempt` on all settlement records; canonical path id only | `packages/reybeam/src/settlement/wave2-path.test.ts:28-58`; release gates in `tests/transport-release-gate.test.ts:73` | Service wiring could skip validator if integrator ignores exports |

### TB-GCP — global control plane

| ID | STRIDE | Threat | Control | Test | Residual risk |
| --- | --- | --- | --- | --- | --- |
| RB-GCP-S | Spoofing | Forged global-plane record for another `message_object_id` | Records bind `message_object_id` + `envelope_digest_ref` to sealed hash, not body | `federation.test.ts:186-189` | Plane authenticity in production requires signed federation feed (not on `main`) |
| RB-GCP-T | Tampering | Attacker stores plaintext routing metadata | `controlPlaneSnapshotHasForbiddenContent` + Wave 4 release gate `PLAINTEXT_AT_GLOBAL_PLANE` | `federation.test.ts:166-185`; `tests/messaging-release-gate.test.ts:73-90` | Misclassified ciphertext as plaintext could false-negative in gate fixtures |
| RB-GCP-R | Repudiation | Operator denies queue event | Ops evidence kinds for kill-switch / halt; durable abuse reports sealed | `ops/kill-switch.test.ts:119-143`; `messaging/abuse-controls.test.ts:135-150` | Global plane is in-memory simulation only |
| RB-GCP-I | Information disclosure | Chat body appears in global JSON | Federation test asserts plaintext and sealed payload absent from plane JSON | `federation.test.ts:182-184` | Hashes and digests remain visible (by design) |
| RB-GCP-D | Denial of service | Metadata spam exhausts plane consumers | Messaging rate limits + gateway rate limits (orthogonal layers) | `gateway/admission.test.ts:97-126`; `abuse-controls.test.ts:76-102` | No dedicated plane-wide quota in domain |
| RB-GCP-E | Elevation of privilege | Global plane used to approve senders or capabilities | Sender approval is local `contacts` policy; gateway requires capability token per action | `messaging/contacts.test.ts:31-43`; `gateway/admission.test.ts:54-58` | Compromised global operator outside ReyBeam domain |

### TB-GW — client ↔ gateway admission

| ID | STRIDE | Threat | Control | Test | Residual risk |
| --- | --- | --- | --- | --- | --- |
| RB-GW-S | Spoofing | Stolen session cookie without capability header | `evaluateReyBeamGatewayAdmission` requires auth + verified capability token | `gateway/admission.test.ts:45-51` | Token theft until expiry (short TTL assumed at integrator) |
| RB-GW-T | Tampering | Client sends `untrustedRequestHints` to bypass checks | Hints ignored; auth still required | `gateway/admission.test.ts:144-157` | Malicious **server** code could ignore domain admission (integration discipline) |
| RB-GW-R | Repudiation | User denies gateway action | Kill-switch and halt seals return `evidenceRecordId` | `ops/kill-switch.test.ts:145-170` | HTTP access logs not covered here |
| RB-GW-I | Information disclosure | Gateway logs memo, HIN, or keys | `assertSafeReyBeamTelemetryRecord` forbidden key set | `observability/observability.test.ts:8-12` | Integrator logging outside ReyBeam bundle |
| RB-GW-D | Denial of service | Flood of `MESSAGING_SEND` | Per-identity rate limiter | `gateway/admission.test.ts:97-126` | Edge DDoS / WAF external |
| RB-GW-E | Elevation of privilege | Agent or automation disengages infrastructure kill switch | `ReyBeamKillSwitchRegistry` rejects `AGENT`/`AI`/`MODEL`; master gate `AI_FLIPPABLE_KILL_SWITCH` | `ops/kill-switch.test.ts:102-117`; `tests/master-release-gate.test.ts:217-238` | Human operator abuse not prevented |

## Cross-boundary financial threats

These threats span boundaries but share one settlement control chain.

| ID | Threat | Control | Test | Residual risk |
| --- | --- | --- | --- | --- |
| RB-FIN-01 | Double spend of same offline object key online | Dedup store tombstone `spent` blocks replay | `durable/dedup.test.ts:52-77`; `wave5/monetary-safety.test.ts:59-72` | Race at persistence adapter layer requires DB uniqueness |
| RB-FIN-02 | Journal posted on Kernel BLOCK/HOLD/DEFER | `validateWave2SettlementAttempt` | `settlement/wave2-path.test.ts:46-58` | Bug in `services/accounts` could bypass (Kernel gating CI separate) |
| RB-FIN-03 | Per-device offline transfer cap exceeded | `perDeviceCapHeld` + master release gate | `wave5/monetary-safety.test.ts:22-37`; `tests/master-release-gate.test.ts:188-201` | Cap values are simulation defaults |
| RB-FIN-04 | Ledger conservation violation | `ledgerConservationHolds` | `wave5/monetary-safety.test.ts:39-55`; `master-release-gate.test.ts:154-167` | Does not detect multi-currency imbalance alone |
| RB-FIN-05 | Transport receipt mistaken for payment | Scoped receipt downgrade blocked; transport cannot assert financial scopes | `scoped-receipt.invariants.test.ts:89-120` | UI mis-labeling out of scope |
| RB-FIN-06 | Live customer funds path activated from ReyBeam | Simulation posture + `LICENSE_REQUIRED` capabilities | `tests/master-release-gate.test.ts:105-116`; `wave5/master-release-gate.ts:150-170` | Misconfigured deployment env vars (ops) |
| RB-FIN-07 | Conflicting digest for same `object_id` | Quarantine on `ENVELOPE_DIGEST_CONFLICT` | `durable/quarantine.test.ts:29-57` | Operator must resolve quarantine manually |

## Abuse-case catalog

| ID | Abuse case | Primary boundaries | Mapped threats | Intended outcome |
| --- | --- | --- | --- | --- |
| AC-01 | Spam / harassment flood to victim mailbox | TB-REL, TB-GW | RB-REL-D, RB-GW-D | Throttle or deny; abuse report sealed |
| AC-02 | Money request from unapproved contact | TB-DEV, TB-GW | RB-DEV-S, RB-GW-E | Refuse before delivery (`SENDER_NOT_APPROVED_FOR_MONEY_REQUEST`) |
| AC-03 | Replay of spent offline transfer at gateway | TB-GW | RB-FIN-01 | Tombstone / duplicate disposition; no journal |
| AC-04 | Relay hop exhaustion attack | TB-REL | RB-REL-D | Drop frame; no store-and-forward reward |
| AC-05 | Borrowed-link helper observes plaintext | TB-REL | RB-REL-I | Ciphertext-only policy; release gate fails build |
| AC-06 | Cross-border partition smuggling | TB-CELL | RB-CELL-T | Queue or deny; no false `delivered` |
| AC-07 | Global-plane content exfiltration | TB-GCP | RB-GCP-I | Digest-only records |
| AC-08 | Gateway credential stuffing | TB-GW | RB-GW-S, RB-GW-D | AUTH_REQUIRED / RATE_LIMITED |
| AC-09 | Agent tries to clear kill switch during incident | TB-GW | RB-GW-E | Flip refused; gate fails |
| AC-10 | Integrator posts journal without Kernel ALLOW | TB-GW | RB-FIN-02, RB-CELL-E | Release gate / validator failure in CI |
| AC-11 | Duplicate envelope identity attack | TB-DEV, TB-GW | RB-FIN-07 | Quarantine; neither digest applied |
| AC-12 | Telemetry harvesting PII from ReyBeam bundle | TB-GW | RB-GW-I | `assertSafeReyBeamTelemetryRecord` throws |

Abuse-case tests (spot checks):

- AC-01: `packages/reybeam/src/messaging/abuse-controls.test.ts:76-102`, `:104-121`
- AC-02: `packages/reybeam/src/messaging/contacts.test.ts:81-100`
- AC-03: `packages/reybeam/src/durable/dedup.test.ts:29-49`
- AC-04: `packages/reybeam/src/transport/relay-policy.test.ts:86-93`
- AC-05: `packages/reybeam/tests/messaging-release-gate.test.ts:56-70`
- AC-06: `packages/reybeam/src/messaging/federation.test.ts:242-266`
- AC-07: `packages/reybeam/src/messaging/federation.test.ts:166-185`
- AC-08: `packages/reybeam/src/gateway/admission.test.ts:45-51`, `:97-126`
- AC-09: `packages/reybeam/src/ops/kill-switch.test.ts:102-117`
- AC-10: `packages/reybeam/src/settlement/wave2-path.test.ts:46-58`
- AC-11: `packages/reybeam/src/durable/quarantine.test.ts:37-57`
- AC-12: `packages/reybeam/src/observability/observability.test.ts:8-12`

## Platform-level residual risks (auditor summary)

1. **Device custody (ADR-0051):** Secure-element vs HSM vs software simulation is undecided; TB-DEV threats assume honest signing surface in domain tests only.
2. **Live capabilities:** `reybeam-offline-transfer` and `reybeam-offline-messaging` have no adapter files; accidental live activation is guarded in release gates but remains a deployment-configuration risk.
3. **Integration bypass:** `packages/reybeam` cannot enforce Kernel gating inside `services/accounts`; repository CI (`scripts/check-kernel-gating.mjs`) is the authoritative mutator gate.
4. **PQ profile:** `reybeam-crypto/2-pq-candidate` is declared; classical Ed25519 simulation paths dominate tests.
5. **Regulatory posture:** All money-movement controls in `docs/reybeam/regulatory-control-matrix.md` are `RESEARCH_REQUIRED` or `LICENSE_REQUIRED` — not counsel-confirmed.
6. **Evidence cross-system integrity:** ReyBeam seals durable events locally; chain-of-custody to external SIEM or regulator endpoints is not attested in this package.
7. **Physical / RF adversaries:** Jamming, relay range extension, and hardware tampering are out of scope for domain-only simulation.

## Maintenance

When adding a ReyBeam control without a test, add a `packages/reybeam/**/*.test.ts` assertion and update the tables above with the new `file:line`. Wave 5 documentation package tests do not yet require this file; auditors should treat this document as the ReyBeam STRIDE companion to `docs/security/audit-readiness/threat-model-stride.md`.