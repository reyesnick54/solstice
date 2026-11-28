# SFF3-003 — Closed native-asset economic constitution

SunRey maintains a **closed native-asset cryptocurrency economy**. The only
native cryptocurrencies permitted for listing and trading on SunRey Exchange are
**SunRey Coin** (`SUNREY_COIN`) and **MoonRey Coin** (`MOONREY_COIN`). Public
tickers remain `NOT_ASSIGNED` until human governance assigns them; simulation
aliases `SR` / `MR` are not production tickers.

## Permitted considerations

- **Fiat accounting currencies** (ISO 4217) may settle authorized SR/MR trades.
- **External stablecoins** may appear only through **PRISM** provider boundaries
  (`packages/payments/src/prism`). They do not enter native cryptocurrency
  trading state and do not mint SR/MR.

## Prohibited within the native exchange and chain monetary plane

Bitcoin, Ethereum, Solana, third-party crypto pairs, wrapped external assets,
permissionless bridges, and ticker-only identification of settlement instruments.

## Canonical implementation map

| Concern | Owner |
| --- | --- |
| Constitution, allowlist, admission, deposit mint guards | `packages/sunrey-chain/src/closed-native-economy` |
| Listing governance integration | `packages/sunrey-exchange/src/closed-native-economy` |
| PRISM external settlement boundary | `packages/payments/src/prism` |
| SFF3-019 sovereign asset firewall | `packages/payments/src/prism/firewall.ts` |
| Native wallet credit guards | `packages/custody/src/closed-native-economy.ts` |
| Non-monetary rights classification overlay | `packages/economic-asset-registry/src/closed-native-economy-classification.ts` |

## Governance

Allowlist, settlement-instrument, and quarantine changes require
`HUMAN_GOVERNANCE` evidence with `aiApproved: false` and multi-party approval.
Simulation remains active; `ENVIRONMENT` stays `simulation`; all `LIVE_*` flags
stay false.

## Migration

Unsupported legacy customer asset rows are **quarantined**, not deleted. Balances
are not invented at quarantine time.