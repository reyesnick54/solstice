# SFF3-006 — ATLAS ISO 20022 financial messaging (simulation)

The **ATLAS Institutional Integration Gateway** lives at
`packages/payments/src/atlas/`. It normalizes institutional banking
messages into the canonical **Institutional Financial Message (IFM)** model
and provides versioned ISO 20022 adapters for simulation conformance.

## Posture

- **No live bank connectivity** — `ATLAS_POSTURE` keeps all `LIVE_*` and
  real-rail flags off.
- **No universal bank compatibility claim** and **no formal ISO certification**
  claim. Supported schema versions are an explicit simulation allow-list.
- Adapters **do not** post journals or issue Execution Authority.

## Canonical model

`InstitutionalFinancialMessage` (`canonical-message.ts`) holds
message id, institution id, instruction / E2E references, amount,
currency, settlement references, remittance, regulatory metadata,
schema version, and lineage to parent messages.

## ISO 20022 families (simulation)

| Family | Purpose |
|--------|---------|
| pain.001 | Customer Credit Transfer Initiation |
| pain.002 | Customer Payment Status Report |
| pacs.008 | FI-to-FI Customer Credit Transfer |
| pacs.009 | FI-to-FI Institution Credit Transfer |
| pacs.002 | FI-to-FI Payment Status Report |
| pacs.004 | Payment Return |
| camt.052 | Intraday account report |
| camt.053 | Account statement |
| camt.054 | Debit/Credit notification |

Versions are listed in `iso20022/versions.ts` (e.g. `pain.001.001.09`).

## Translation and validation

- **Safe XML** (`xml/safe-xml.ts`) — no DTD/entities, size/depth/element caps.
- **Validators** reject invalid currency/amount, missing fields, duplicate
  message ids, unsupported versions, inconsistent refs, and unauthorized
  institutions.
- **Institution profiles** (`profiles/`) isolate per-bank mandatory fields
  and currency allow-lists.

## Payment status normalization

`status-engine.ts` maps ISO status codes (e.g. `ACCP`, `ACSC`) onto the
existing rail `NormalizedPaymentStatus` and product `PaymentLifecycleStatus`.
**Acceptance (`ACCP`, `ACTC`, …) is not settlement finality** — only codes
such as `ACSC` promote to settled.

## Evidence and lineage

Every accepted inbound message appends a **lineage record** (original payload
hash + canonical snapshot hash) and seals `ATLAS_ISO20022_INBOUND` evidence.

## Statement ingestion

`StatementIngestionEngine` enforces duplicate detection, optional electronic
sequence progression, institution authentication, and account ownership binding.

## Simulation demo

```bash
node --experimental-strip-types --disable-warning=ExperimentalWarning \
  --test packages/payments/src/atlas/atlas.test.ts
```

`runAtlasSimulatedInstitutionalExchange()` walks payment request → acceptance
→ pending → settlement → statement → reconciliation placeholder → return.

## Integration hooks

- **Provider runtime** — `integration/provider-bridge.ts`
- **Reconciliation** — optional `FinancialProviderReconciliationPort` snapshot
- **Evidence Vault** — `integration/evidence-bridge.ts`