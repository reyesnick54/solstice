# SFF3-026 — PRISM Executable Quotations and Liquidity Reservation Protocol

## Owner

`packages/payments/src/prism-executable-quotes`

Capability id: `sunrey-prism-executable-quotations`

## Purpose

Ground SR/MR purchases, sales, fiat conversions, and external payment legs in
**verifiable executable** or clearly **indicative** terms, with concurrency-safe
liquidity reservation across fiat, custody, market-maker inventory, RFQ, external
provider, and institutional settlement pools.

## Boundaries

- Does **not** post ledger journals or issue Execution Authority.
- Does **not** activate live providers or flip `LIVE_*` flags.
- Does **not** use PEVE, HIN scores, or MoonRey productive measurements as
  automatic executable prices.
- Exchange order books are consumed through the canonical
  `packages/sunrey-exchange` matching sort; depth math lives in PRISM.

## Core objects

| Object | Role |
| --- | --- |
| `ExecutableEconomicQuote` | Firm or indicative economic terms with binding digest |
| `LiquidityReservation` | Lifecycle-managed hold tied to quote and optional capsule |

Quote classifications: `INDICATIVE`, `EXECUTABLE_UNRESERVED`,
`EXECUTABLE_RESERVED`, `EXPIRED`, `WITHDRAWN`, `FILLED`, `PARTIALLY_FILLED`.

Reservation lifecycle: `REQUESTED` → `CONFIRMED` → `ACTIVE` → consumption /
release terminals, with `DISPUTED` and `EXCEPTION` for uncertain external state.

## Integration

- **Exchange:** `packages/sunrey-exchange/src/prism/order-book-levels.ts`
- **Settlement capsule:** `bindQuoteValidityToCapsule`
- **Universal rail:** quote and reservation references may attach to
  `FinancialRailInstruction` fields without mutating ledger authority.

## Operations

Monitoring helpers expose quote and reservation projections for customers,
institutions, and operations staff (`listQuotesForPrincipal`,
`listReservationsForPrincipal`).

Recovery after restart reconciles uncertain external reservations before any
automatic release (`recoverReservationsAfterRestart`).