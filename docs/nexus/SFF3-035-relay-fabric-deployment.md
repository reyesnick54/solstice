# SFF3-035 NEXUS relay fabric — deployment and local multi-node development

## Scope

Simulation-only relay mesh for encrypted economic message transport. Production libp2p bindings remain disabled; `ENVIRONMENT` stays `simulation`.

## Local three-relay sandbox

Each relay uses a **distinct operator identity** and in-memory pending store (not shared across operators):

| Relay ID | Operator | Port | Region |
| --- | --- | ---: | --- |
| `relay_alpha` | `operator:nexus_alpha_corp` | 7101 | US-EAST |
| `relay_bravo` | `operator:nexus_bravo_gmbh` | 7102 | EU-CENTRAL |
| `relay_charlie` | `operator:nexus_charlie_pte` | 7103 | AP-SOUTHEAST |

```bash
cd /path/to/solstice
npm install
node --experimental-strip-types --disable-warning=ExperimentalWarning --test \
  packages/sovereign-financial-fabric/src/nexus/relay-fabric/network-scenarios.test.ts
node --experimental-strip-types --disable-warning=ExperimentalWarning --test \
  tests/sff3-035-nexus-relay-fabric.test.ts
```

## Bootstrap and operator onboarding

1. Register operator in canonical identity (`services/identity` wiring in production).
2. Seal admission evidence (`admissionEvidenceRef`) through governance ops qualification workflow.
3. Call `onboardRelayOperator` with `RelayOnboardingPacket` (see `bootstrap.ts`).
4. Publish privacy-preserving peer records via `buildPrivacyPreservingPeerRecord` — never raw wallet or contact graphs.

## Client resilience (mobile / web)

- Prefer multiple admitted relays from `discoverEligibleRelays` + `selectRelays`.
- Retry with `planRelayFailover` when primary relay health reports `healthy: false`.
- Treat delivery acknowledgements as transport receipts only (`financialAuthorization: false`).
- Use encrypted pending retrieval on reconnect (`collectPending`).

## Blockchain unavailability

When chain evidence is unavailable, relays may continue using **cached identity attestations** that remain authenticated and non-revoked (`allowCachedIdentityWhenChainUnavailable`). This supports scenario J only; it does not relax Kernel or Execution Authority requirements for financial mutation.

## Qualification

`buildNexusRelayFabricQualificationReport` and repository CI (`npm run ci`) include SFF3-035 regression tests. Integrate with existing sandbox deployment qualification in `docs/deployment/SUNREY_HETZNER_SANDBOX_DEPLOYMENT.md` as a non-authoritative messaging plane check.