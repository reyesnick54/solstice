# SFF3-046 — NEXUS Productive Capacity Discovery and Reservation Protocol

**Reference:** `SFF3-046`  
**Family:** NEXUS (simulation only)  
**Owner:** `packages/sovereign-financial-fabric/src/nexus/productive-capacity`

## Objective

Governed infrastructure for authorized humans, enterprises, AI agents, and autonomous
systems to discover, compare, negotiate, and reserve **verified productive capacity**.
Capacity reservations are **commercial service rights**, not ownership interests,
securities, or claims on MoonRey supply.

## Capacity supply tiers

| Tier | Reservable |
|------|------------|
| Theoretical installed | No |
| Reported operating | No (alone) |
| Independently verified | Yes |
| Commercially available | Yes |
| Reserved / Delivered | Accounting states |

Theoretical capacity is never treated as immediately executable commercial supply.

## Core types

- `ProductiveCapacityOfferV1` — signed, versioned commercial offer with evidence and restrictions.
- `ProductiveCapacityReservationV1` — lifecycle-tracked reservation with optional PEI and PRISM funding refs.

## Reservation lifecycle

`REQUESTED` → `PROVIDER_CONFIRMATION_PENDING` → `PROVISIONALLY_RESERVED` → `CONFIRMED` → `ACTIVE` → consumption terminals (`PARTIALLY_CONSUMED`, `FULFILLED`, `RELEASED`, `EXPIRED`, `CANCELLED`, `DISPUTED`, `EXCEPTION`).

External provider confirmation is required before `CONFIRMED`. Aggregate confirmed reservations cannot exceed verified available quantity unless `QUALIFIED_OVERBOOKING` is explicitly declared on the offer.

## Integrations

| System | Role |
|--------|------|
| Productive capacity registry / PEG claims | Double-count prevention via claim fingerprint occupancy |
| NEXUS negotiation | `NexusAgentNegotiationEngine` OFFER/COUNTER turns |
| Proof of Economic Intent | `buildCapacityPeiTermsDigest` binds exact reservation terms |
| PRISM | `InMemoryPrismFundingReservationPort` — funding separate from capacity |
| Commercial agreements | `bindCommercialAgreement` cryptographic terms digest |

## Monetary invariants

This protocol **does not** alter MoonRey supply, establish an MR price, or post ledger journals.

## Developer surfaces

- `createProductiveCapacityProviderSdk` — publish offers, discover, reserve (simulation).
- `buildCapacityDashboardSnapshot` — operational metrics for providers and operators.

## Simulation scenarios

Scenarios A–J are exercised in `productive-capacity.test.ts` and the synchronous scenario registry in `simulations.ts`.