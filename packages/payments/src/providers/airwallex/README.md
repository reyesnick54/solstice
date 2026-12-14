# Airwallex: company treasury payouts

SunRey Technology Inc. pays its own funds to registered team members through
Airwallex. Live capability `treasury.payouts.airwallex` (ADR-0048), funds
class `COMPANY_TREASURY`. It plugs into the provider-neutral
`TreasuryPayoutService` in `../treasury`, which applies the same limits,
second-person approval, Kernel check and duplicate-safe sending as for Nium.

## Countries

| Country | Currency | Method | Coverage |
| --- | --- | --- | --- |
| United States | USD | Local (ACH, ABA routing) | Confirmed |
| United Kingdom | GBP | Local (Faster Payments, sort code) | Confirmed |
| Greece | EUR | Local (SEPA, IBAN) | Confirmed |
| Bahrain | BHD | SWIFT (IBAN + BIC) | Confirmed for SWIFT; local BHD is not offered to US-based customers |
| Antigua and Barbuda | USD | SWIFT | Not named in Airwallex docs |
| Saudi Arabia | USD | SWIFT (IBAN + BIC) | Not named in Airwallex docs |

Recipients default to the first configured provider whose route to their
country is confirmed. With Airwallex listed before Nium, the US, UK, Greece
and Bahrain go through Airwallex, and Saudi Arabia and Antigua through Nium.
An unconfirmed Airwallex route is used only when chosen explicitly.

## How it talks to Airwallex

- Logs in with `x-client-id` and `x-api-key` and reuses the 30-minute token
  until a minute before `expires_at`; a 401 triggers one re-login.
- Creates beneficiaries with `POST /api/v1/beneficiaries/create`.
- Creates transfers with `POST /api/v1/transfers/create`. Its `request_id` is
  derived from the SunRey payout id; Airwallex rejects a reused `request_id`
  for 7 days (`request_id_duplicate`), which is treated as "look it up".
- Looks up transfers by `request_id` and accepts only items whose
  `request_id` matches.
- PAID can still turn into FAILED if the receiving bank rejects it, so paid
  payouts are re-checked for 7 days and a late failure is recorded as RETURNED.

## Going live

```
SUNREY_LIVE_CAPABILITIES=treasury.payouts.airwallex   # add to any existing list
SUNREY_LIVE_AUTHORIZED_BY=<name and date>
SUNREY_AIRWALLEX_ENVIRONMENT=sandbox                  # production only when ready
SUNREY_AIRWALLEX_CLIENT_ID=...
SUNREY_AIRWALLEX_API_KEY=...
SUNREY_AIRWALLEX_LOGIN_AS=...                         # only if the key covers several accounts
```

Run `runAirwallexReadinessCheck` first; it moves no money.

## Assumptions to confirm on the first sandbox call

- Beneficiary field requirements per route (Airwallex's dynamic schema may
  require names or an address for personal beneficiaries).
- `reason` values accepted for team payouts (callers pass them as the
  purpose code).
- Whether Antigua and Saudi Arabia SWIFT routes are accepted (use Airwallex's
  transfer validation before marking them confirmed).
