# HELIOS venue gateway

Real-venue order connectivity for HELIOS, built and tested in simulation.
Step 1 of the HELIOS live trading experiment plan.

## What it does

```
HELIOS proposal
  → HeliosExperimentDesk          experiment policy (modes, kill switch, limits)
  → HeliosOrderLifecycleService   Kernel port, risk re-check, capital reservation
  → OutboxHeliosProviderPort      queues the order (synchronous lifecycle)
  → VenueOrderPump                talks to the venue (asynchronous)
  → KrakenVenueGateway            Kraken Spot REST wire format, signed
  → KrakenTransport               simulated here; real HTTPS only in HELIOS Lab
  ← fills → lifecycle reconcile → ExperimentBook → venue cash cross-check
```

Every desk decision is written to a hash-chained event log (`verifyEventLog`).

## Guarantees the tests prove

- Request signing matches Kraken's published API-Sign test vector, and the
  simulator rejects bad signatures and replayed nonces.
- Money and quantities are integer units end to end. Fees round up to the cent.
- One proposal id is dispatched at most once.
- An ambiguous submit (timeout, service error) is **never re-sent**. It is looked
  up by its deterministic `cl_ord_id`. Only a venue answer of "no such order",
  repeated after a 2-minute grace period, marks it not placed.
- Refusals before processing (auth, nonce, permission, rate limit) are treated
  as not placed, and the cash reservation is released at once.
- The book is built only from venue fills and is compared with the venue's cash
  on every sync (`venueCashDriftMinorUnits`).
- Shadow mode sends nothing. Approve-each mode holds orders for a person.
- Kill switch: cancels resting orders, withdraws queued ones, blocks new ones,
  and restarts in shadow mode.
- Limits: allowed instruments, venue minimum, 25% of equity per order, one open
  position, 5% daily and 20% total loss halts on buys (sells still allowed),
  10 orders per hour, quotes older than 60 seconds, no selling more than held.
- Readiness check fails if the key can withdraw, cannot trade, the pair rules
  differ from the adapter's, the clocks disagree, or the account holds more than
  the experiment cap.

## Fixes to the shared order lifecycle

- A market order that fills before its acknowledgement is reconciled
  (SUBMITTED → ACKNOWLEDGED → FILLED) instead of throwing.
- A second partial fill no longer throws (same-state transition is an update).
- A cancel the venue has only queued stays CANCEL_PENDING until confirmed.
- Reconciled rejections and cancellations release the capital reservation.
- Fill notional scales by `quantityDecimals` for fractional (crypto) quantities.

## What is a simulator assumption

`SimulatedKrakenExchange` follows Kraken's documented wire format, but these
are assumptions, not Kraken facts: taker 0.40% and maker 0.25% fees, fill at
the touch with unlimited depth, the error string for a duplicate open
`cl_ord_id`, and the exact response fields of OpenOrders, ClosedOrders and
QueryTrades beyond those used here. The first live step must confirm them with
a validate-only order and a read-only lookup.

## Going live (ADR-0048)

HELIOS trades a real venue from this repository through the live capability
`helios.venue.kraken_spot`. The live connection is `kraken/live-transport.ts`,
the only file allowed to reach api.kraken.com for trading. It refuses to start,
and refuses every request, unless the deployment sets:

```
SUNREY_LIVE_CAPABILITIES=helios.venue.kraken_spot
SUNREY_LIVE_AUTHORIZED_BY=<name and date of the person who authorized it>
SUNREY_KRAKEN_API_KEY=<trade-only key>          # secret
SUNREY_KRAKEN_API_SECRET=<its private key>      # secret
```

Build a live desk with `environment: 'LIVE'` and
`liveCapability: KRAKEN_LIVE_CAPABILITY`. Orders are then `LIVE`, marked with
`liveExecution: true`, and their fills `simulation: false`. Removing the
capability from the deployment stops the next order before it reaches Kraken.

Still to build before the first live order: the runner that hosts the desk
and the helios.sunrey.xyz dashboard, and durable storage for the outbox,
order store and event log so a restart cannot lose an in-flight order.
