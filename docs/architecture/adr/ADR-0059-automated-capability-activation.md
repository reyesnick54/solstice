# ADR-0059 — Automated capability activation

**Engineering status:** ACCEPTED (product owner decision, 26 December 2026)  
**Legal / regulatory confidence:** RESEARCH_REQUIRED — not a legal opinion  
**Implementation status:** IMPLEMENTED on `main`  
**Affected subsystem:** `packages/config` (`automated-activation.ts`, `live-capabilities.ts`)  
**Amends:** ADR-0048 (how a declared capability goes live)  
**Supersedes:** the Wave 11 P11.7 multi-approval activation state machine

## Context

ADR-0048 made SunRey a live architecture: a declared capability goes live when the deployment lists it
and names an operator. Wave 11 (P11.7) added a multi-approval state machine on top of that: recorded
evidence, Ed25519 signatures from distinct human roles, and a 72-hour time lock, for every capability.

That design does not fit a commercial product:

- It applied SkyRey civic governance (a GO report, counsel packs, an audit package) to capabilities that
  have nothing to do with SkyRey, such as HELIOS trading venues and team payouts.
- The production approver directory and evidence binding were empty, so no capability could go live.
- Human approval rounds do not scale. The per-transaction path already needs no human: every consequential
  action goes through the Compliance Kernel's six proofs, a signed Execution Authority and sealed evidence.
- Later repairs let adapters accept an activation store from their caller, which is an injection point.

## Decision

Capability activation is fully automated. There is no human approval step, no approver directory and no
time lock. A requested capability is active when every check below passes, evaluated in this order; the
first failure is the refusal reason.

| # | Check | Refusal |
| --- | --- | --- |
| 1 | Declared in the Live Capability Registry | `UNREGISTERED` |
| 2 | Status ACTIVATABLE; customer money also needs a licence reference recorded in a reviewed change | `LICENSE_REQUIRED` |
| 3 | Listed in `SUNREY_LIVE_CAPABILITIES` | (not requested) |
| 4 | Operator named in `SUNREY_LIVE_AUTHORIZED_BY` | `AUTHORIZATION_MARKER_MISSING` |
| 5 | Not covered by `SUNREY_LIVE_KILL_SWITCH` (an id, or `ALL`) | `KILL_SWITCH_ENGAGED` |
| 6 | Release build: branch `main`, full 40-character commit id, not a pull-request preview | `BUILD_PROVENANCE_*` |

Build provenance comes from `SUNREY_BUILD_BRANCH` / `SUNREY_BUILD_COMMIT` when set, otherwise from
Render's `RENDER_GIT_BRANCH` / `RENDER_GIT_COMMIT`; `IS_PULL_REQUEST=true` always refuses. The release
branch is a constant, not configuration.

**Trust root.** Whoever can deploy a build of `main`. Pull-request previews, branch deploys and builds
without provenance can never switch anything on. Deploys should run only after CI passes (Render:
auto-deploy "after CI checks pass"), so a release build is also a tested build.

**No injection point.** The gate reads the deployment environment and nothing else. There is no
activation store, override, context hook or adapter option. Tests switch a capability on the same way
production does: by giving it a release-build environment.

**Evidence.** Every request yields an `ActivationVerdict` (policy `sunrey-automated-activation/1`) with
the operator, build commit and branch, the refusal if any, and a sha256 digest, returned in
`resolveLiveCapabilities(env).verdicts` for the caller to seal in the Evidence Vault.

**What does not change.**

- Customer money (payments, banking rails, customer trading, custody, the Exchange) still needs a licence
  or regulated-partner reference recorded in the registry. Automation verifies that it is there; it
  cannot replace it.
- SkyRey capabilities remain `LICENSE_REQUIRED`. The SkyRey go/no-go report, counsel packs and audit
  package remain the evidence for that licensing work, not a runtime gate.
- The compile-time `LIVE_*` flags and `ENVIRONMENT` remain the customer-platform defaults.
- Every transaction still needs a Kernel decision and Execution Authority.

## Consequences

- The nine ACTIVATABLE company-treasury capabilities can go live from a release deploy that lists them.
- Anyone able to merge to `main` and deploy can switch an activatable capability on. Branch protection,
  required CI and the kill switch are the controls.
- The formal model `AUTOMATED_CAPABILITY_ACTIVATION` replaces `CAPABILITY_MULTI_APPROVAL_ACTIVATION`.
