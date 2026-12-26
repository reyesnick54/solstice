# ADR-0048 Live capability architecture

**Engineering status:** ACCEPTED (product owner decision, 2026-12-13)  
**Legal / regulatory confidence:** RESEARCH_REQUIRED  
**Affected subsystem:** `packages/config` (Live Capability Registry), `packages/platform/src/helios` (first live capability)  
**Supersedes:** the repository-wide "simulation only, no real network calls" rule in `AGENTS.md`  
**Amended by:** ADR-0059 (activation is automated: a release-branch build must request the capability; no human approvals)

## Context

SunRey was built as a simulation-only tree: `ENVIRONMENT=simulation`, every
`LIVE_*` flag `false`, and an agent rule forbidding real network calls. That
kept customer money safe while nothing was licensed, but it also made it
impossible for any part of SunRey to operate in the real world, including
HELIOS trading the company's own money.

The product owner decided that SunRey is a live architecture and that HELIOS
is part of it. HELIOS must be able to trade a real venue from this repository.

## Decision

Real-world connectivity is switched on **per capability, at runtime**, never
for the whole platform at once.

1. Every live capability is declared in the Live Capability Registry
   (`packages/config/src/live-capabilities.ts`, mirrored in
   `docs/architecture/live-capability-registry.json`) with its owner, funds
   class, allowed network hosts and the only adapter files that may connect.
2. A capability is live only when the deployment lists it in
   `SUNREY_LIVE_CAPABILITIES` and names the person who authorized it in
   `SUNREY_LIVE_AUTHORIZED_BY`. Nothing is live by default.
3. Capabilities that touch **customer funds** are `LICENSE_REQUIRED` and cannot
   be activated by configuration until a licence reference is recorded in the
   registry by a reviewed change.
4. A live adapter must call `assertLiveCapabilityActive(<id>)` when created and
   on every request, so removing the capability from the deployment stops it
   on the next request.
5. Tests never make real network calls. Live adapters take an injectable
   transport or `fetch`, and tests use simulators.
6. The compile-time `LIVE_*` flags in `flags.ts` keep their meaning as the
   customer-platform defaults and stay `false`. They are not how a capability
   goes live.

First capability: `helios.venue.kraken_spot`, HELIOS trading the SunRey
Technology Inc. Kraken Spot account with company funds, a trade-only key and
no withdrawals. Adapter: `packages/platform/src/helios/venue-gateway/kraken/live-transport.ts`.

## Enforcement

- `scripts/check-deployment-posture.py` fails CI if a deployment lists an
  unregistered or `LICENSE_REQUIRED` capability, if a customer-funds capability
  is `ACTIVATABLE` without a licence, or if an activatable capability's adapter
  is missing or does not assert its capability.
- The HELIOS order lifecycle accepts `LIVE` orders only from a service wired to
  a live provider with an active capability, re-checked at submission.
- The Compliance Kernel, Execution Authority, ledger and evidence rules are
  unchanged.

## Consequences

- HELIOS can trade a real venue from `solstice` once the deployment switches
  the capability on.
- Customer-facing live functions (payments, banking, customer trading,
  custody, exchange) remain impossible to switch on without a licence recorded
  in a reviewed change.
- The safety argument moves from "nothing can connect" to "only declared,
  authorized capabilities can connect, each to its own hosts".

## Open questions

- Counsel review of HELIOS trading company treasury funds (see the HELIOS Live
  Trading Experiment Plan, legal structure section).
- Moving the authorization marker from an environment variable to a signed,
  expiring approval held in the Evidence Vault.
