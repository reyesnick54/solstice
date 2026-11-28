# SFF3-019 — PRISM Sovereign Asset Firewall

Operationalizes the **SFF3-003** closed native-asset constitution through a
cross-domain **Sovereign Asset Firewall** owned by PRISM
(`packages/payments/src/prism`). The firewall extends existing admission
controls; it does not create a competing asset registry.

## Native-only cryptocurrency rule

SunRey Exchange may list and trade **only**:

- SunRey Coin (`SUNREY_COIN`, simulation aliases `SR`)
- MoonRey Coin (`MOONREY_COIN`, simulation aliases `MR`)

Fiat currencies may settle authorized trades. External stablecoins settle only
within the **External Settlement Perimeter** via provider-confirmed PRISM flows.
They never enter native SR/MR wallet balances, chain currency registration, or
exchange crypto trading state.

## Canonical `AssetAdmissionDecision`

Every material admission evaluation produces `AssetAdmissionDecision`
(`packages/payments/src/prism/firewall-types.ts`) with:

- Requested identity, classification, action, subsystem, provider reference
- Policy version bundle (closed-native + PRISM boundary + firewall schema)
- Authorization status, reason, evidence reference, expiry
- Explicit `mintsNative: false` and `altersNativeSupply: false`

Classifications include `UNKNOWN_OR_UNVERIFIED` for ticker-only or incomplete
instrument identity.

## Enforcement surfaces

| Surface | Integration |
| --- | --- |
| API admission | `packages/sunrey-exchange/src/closed-native-economy/api-guard.ts` |
| Exchange listing | `packages/sunrey-exchange/src/closed-native-economy/listing.ts` |
| Order validation | `packages/sunrey-exchange/src/closed-native-economy/order-guard.ts` |
| Pre-trade validation | `packages/sunrey-exchange/src/production-core/validation.ts` |
| Custody / wallet credit | `packages/custody/src/closed-native-economy.ts` |
| External funding | `packages/payments/src/prism/external-funding.ts` |
| Chain admission | `packages/sunrey-chain/src/closed-native-economy/admission.ts` |
| Incidents | `packages/payments/src/prism/incidents.ts` |
| Monitoring | `packages/payments/src/prism/monitoring.ts` |

Ledger posting and Kernel gating remain canonical: decisions set
`kernelCorrelationRequired` / `executionAuthorityRequired` where posting would
occur, but this package does not post journals or issue Execution Authority.

## External funding

Provider-confirmed stablecoin settlement may establish **eligible fiat funding**
only after provider authentication, instrument verification, compliance review,
external finality, and confirmed fiat conversion or settlement obligation. It
never mints SR/MR.

## Governance

Native cryptocurrency allowlist amendments require the **SFF3-003** human
governance path (`evaluateClosedNativeGovernanceChange`). Provider registry
changes alone cannot widen native crypto listings.

## Posture

`ENVIRONMENT` remains `simulation`. All `LIVE_*` flags stay `false`. Mainnet and
live settlement remain disabled.