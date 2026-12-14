# Nium: company treasury payouts

SunRey Technology Inc. pays its own funds to registered team members through
Nium. Live capability `treasury.payouts.nium` (ADR-0048), funds class
`COMPANY_TREASURY`. Person-to-person transfers of team members' own money are
not this capability; those are customer funds and stay `LICENSE_REQUIRED`.

## Countries

| Country | Currency | Method | Account details |
| --- | --- | --- | --- |
| United States | USD | Local (ACH) | Account number + ABA routing number |
| United Kingdom | GBP | Local (Faster Payments) | Account number + sort code |
| Greece | EUR | Local (SEPA) | IBAN |
| Bahrain | BHD (3 decimals) | International wire | IBAN + SWIFT/BIC |
| Antigua and Barbuda | USD | International wire | Account number + SWIFT/BIC |
| Saudi Arabia | SAR | Local bank transfer | IBAN |

IBANs are checked (prefix, length, mod-97) before anything reaches Nium.

The payout service is provider-neutral and lives in `../treasury`; Airwallex
(`../airwallex`) plugs into the same service. By default Saudi Arabia and
Antigua route through Nium, whose coverage there is confirmed.

## How a payout runs

1. A team member's bank details are registered once as a Nium beneficiary.
2. Someone requests a payout. Deterministic limits apply: registered
   recipient, enabled currency, per-payout cap, daily count, kill switch,
   purpose code.
3. A **different person** approves it.
4. The Kernel port must return ALLOW with an Execution Authority id. A refusal
   is returned unchanged and nothing is sent.
5. It is sent once, with a deterministic `externalId` that is also the
   `x-request-id` idempotency key.
6. Its status comes only from Nium's audit endpoint, looked up by `externalId`.
   An ambiguous send (timeout, server error, duplicate) is looked up, never
   re-sent; only "no such payout" after a 2-minute grace marks it not placed.

Every step is written to a hash-chained event log (`verifyEventLog`).

## Going live

Deployment settings (secrets in Render, never in code or chat):

```
SUNREY_LIVE_CAPABILITIES=treasury.payouts.nium        # add to any existing list
SUNREY_LIVE_AUTHORIZED_BY=<name and date>
SUNREY_NIUM_ENVIRONMENT=sandbox                       # production only when ready
SUNREY_NIUM_API_KEY=...
SUNREY_NIUM_CLIENT_HASH_ID=...
SUNREY_NIUM_CUSTOMER_HASH_ID=...                      # SunRey Technology Inc. as a Nium customer
SUNREY_NIUM_WALLET_HASH_ID=...                        # the company wallet
```

Run `runNiumReadinessCheck` first: it confirms the credentials, the client,
the wallet and its balance format, and moves no money.

## Assumptions to confirm on the first sandbox call

Taken from Nium's documentation but not fully specified there:

- The payout response field carrying the system reference number
  (`system_reference_number` or `systemReferenceNumber` are both accepted).
- The audit response shape (a list of entries with `status`).
- The wallet balance shape (`balances` with `curSymbol`/`balance`).
- Routing-code labels (`ACH CODE`, `SORT CODE`, `SWIFT`) against Nium's
  Payout Validation Schema.
- The production base URL (`api.spend.nium.com`), as published.
- Purpose codes: callers must pass the code Nium expects for the payout reason.

`SimulatedNium` follows the documented behaviour; its FX rates and response
field names are test assumptions.

## Not yet connected

Wiring into the payments service's corridor routing and posting company
treasury journals to the Ledger with the Execution Authority are the next
step, together with the beta.sunrey.xyz screens.
