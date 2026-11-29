# SFF 3.0 shared protocol and security foundations

SFF 3.0 adds a **shared specification layer** for interoperable economic
communication among ATLAS, PRISM, and NEXUS. The canonical owners of money
movement remain unchanged:

- `packages/money` — integer minor units
- `packages/permissions` — `ActionIntent` and Execution Authority
- `packages/kernel` — Compliance Kernel decisions
- `packages/ledger` — journal posting
- `packages/evidence` — Evidence Vault sealing
- `packages/events` — durable envelopes and operation coordination

`packages/sff-shared-foundations` holds versioned object schemas, deterministic
serialization and domain-separated hashing, the common economic transaction
lifecycle, correlation identifiers, idempotency and replay rules, privacy
classification, cryptographic key separation requirements, threat-model
controls, golden test vectors, and a simulation-only integration harness.

## Protocol version

- Protocol label: `3.0.0`
- Schema prefix: `sunrey.sff3.<object>.v1`
- Simulation network: `sunrey-simulation`

## Economic objects (specification)

InstitutionalAccountReference, InstitutionalStateAttestation,
LedgerStateCommitment, EconomicIntent, AuthorizationReference,
FinancialReservation, EconomicSettlementCapsule, SettlementLeg,
SettlementEvidence, AtlasSettlementCertificate, NexusEconomicMessage,
ProofOfEconomicIntent, EconomicReceipt, and ProviderFinalityEvidence.

PRISM executable quotation protocol objects (`ExecutableEconomicQuote`,
`LiquidityReservation`) are specified at
`packages/payments/src/prism-executable-quotes` (SFF3-026) and bind to
`EconomicSettlementCapsule` without becoming ledger or Exchange owners.

Each object carries explicit `protocolVersion`, privacy class, replay
nonce/expiry, correlation bundle, and a commitment id derived from canonical
bytes — never from `JSON.stringify`.

## Lifecycle

Monotonic states from `CREATED` through `RECONCILED`, with terminal rejection,
expiry, cancel, exception, and compensating `REVERSED` flows. Irreversible
finality timestamps block in-place regression; reversal requires a new
transaction reference.

## Authority boundary

This package does **not**:

- Open accounts or post ledger journals
- Issue or verify Execution Authority
- Activate production or flip `LIVE_*` flags
- Mint assets or become a second protocol root (`packages/sunrey-protocol` remains forbidden)

Simulation-only harness entry point: `runSffIntegrationHarness`.