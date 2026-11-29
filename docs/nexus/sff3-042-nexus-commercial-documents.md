# SFF3-042 — NEXUS Programmable Commercial Document Protocol

**Reference:** `SFF3-042`  
**Owner:** `packages/sovereign-financial-fabric/src/nexus/commercial-documents`  
**Environment:** simulation only

## Purpose

Authenticated economic participants create, exchange, negotiate, accept, and verify:

- **SignedEconomicInvoice** — itemized payable documents with deterministic totals
- **ProgrammableCommercialAgreement** — versioned commercial terms with negotiation lifecycle
- **SignedPaymentRequest** — payment instructions bound to invoices/agreements and optional PEI/PRISM quotation refs

Cryptographic signatures establish **integrity and provenance**. They are **not** claims of legal enforceability in every jurisdiction, and they are **not** Execution Authority.

## Separation of acceptance and payment

| Action | Authorizes ledger payment |
| --- | --- |
| Contract acceptance | **No** |
| Signed payment request | **No** (input to Kernel / mandate workflows) |
| PEI + Kernel ALLOW + EA | Canonical spine only |

## Invoice integrity

Material terms (amount, currency, beneficiary, line items, payment terms, due date, contract reference) hash into `invoiceCommitmentId`. Mutations break verification.

Payment status (`PARTIALLY_PAID`, `PAID`, `OVERDUE`, …) is **derived** from canonical settlement records, not self-asserted lifecycle alone.

## Agreement versioning

Counteroffers reference `counterofferOfVersionId` / `parentAgreementVersionId`. Acceptance binds `signedTermsCommitmentId` for the exact version.

## Tests

- `packages/sovereign-financial-fabric/src/nexus/commercial-documents/commercial-documents.test.ts`
- `tests/sff3-042-nexus-commercial-documents.test.ts`
- `tools/architectural-linter/src/sff3-042-commercial-documents.constitution.test.ts`