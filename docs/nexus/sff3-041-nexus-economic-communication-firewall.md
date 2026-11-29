# SFF3-041 — NEXUS Economic Communication Firewall (ECF)

**Reference:** `SFF3-041`  
**Owner:** `packages/sovereign-financial-fabric/src/nexus/economic-communication-firewall`  
**Environment:** simulation only

## Purpose

The Economic Communication Firewall protects humans, institutions, AI agents, enterprises, and machines against malicious economic messages, impersonation, fraudulent payment requests, prompt injection, and attempts to bypass SunRey's financial execution authorities — while preserving end-to-end encryption.

Relay operators perform transport security on routing metadata and ciphertext references only. Application plaintext is decrypted and evaluated at authorized endpoints.

## Layered evaluation

| Layer | Boundary | Controls |
| --- | --- | --- |
| **A — Relay** | Decentralized relay fabric | Connection authentication, envelope validation, quotas, replay detection, rate limits |
| **B — Endpoint** | Sovereign inbox / EMP consumer | Schema validation, signature binding, identity and recipient binding, expiry, attachments |
| **C — Economic** | Decrypted economic payload | Mandate eligibility, counterparty trust (non-authoritative), payment-request fraud, transaction-intent comparison, communication restrictions |
| **D — Execution** | Financial spine | Kernel gating requirement, risk engine, evidence-gated spendability — independent Execution Authority |

## `EconomicCommunicationSecurityDecision`

Canonical decision object issued by `EconomicCommunicationFirewallService.evaluate()`:

- Decision identifier, message reference, sender/recipient identity
- Message classification, credential and payload verification status
- Applicable mandate, risk classification, required verification and user action
- Policy reference, reason codes, expiration
- User-facing `securityClassification`: `VERIFIED`, `VERIFICATION_REQUIRED`, `SUSPICIOUS`, `RESTRICTED`, `REJECTED`, `EXPIRED`, `REVOKED`

Verified identity never implies legitimate commercial intent (`trustScoreNote: TRUST_SCORE_NON_AUTHORITATIVE`).

## Helios prompt injection gateway

`evaluatePromptInjectionGateway` treats all natural language as untrusted. Executable financial parameters must be bound separately from model summaries. Economic messages cannot override mandates, expand tool permissions, or retrieve signing keys.

## Integrations

| System | Role |
| --- | --- |
| NEXUS EMP (SFF3-039) | Message schema and validation at endpoint layer |
| NEXUS relay fabric (SFF3-035) | Transport security without plaintext |
| Sovereign Economic Identity (SFF3-034) | Credential and impersonation signals |
| Proof of Economic Intent (SFF3-040) | Economic terms binding (downstream execution) |
| ATLAS agent firewall (SFF3-015) | Agent mandate patterns in prompt gateway |
| Compliance Kernel | Execution layer spine — ECF never issues EA |
| Evidence Vault | Minimized decision, incident, and abuse-report sealing |

## Adversarial qualification

`runEcfAdversarialScenarios()` covers scenarios **A–M** (bank impersonation, beneficiary substitution, duplicate invoices, expired requests, malicious attachments, prompt injection, agent mandate crossing, revoked credentials, unauthorized crypto purchase, relay tampering, replay, false settlement, unauthorized history disclosure).

## Tests

- `packages/sovereign-financial-fabric/src/nexus/economic-communication-firewall/ecf.test.ts`
- `tests/sff3-041-nexus-economic-communication-firewall.test.ts`
- `tools/architectural-linter/src/sff3-041-nexus-ecf.constitution.test.ts`