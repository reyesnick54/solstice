# SFF3-033 PRISM recovery operational runbooks (simulation)

## Unknown provider outcome after international payout

1. Confirm `ENVIRONMENT=simulation` and `LIVE_PAYMENTS_ENABLED=false`.
2. Open ATLAS settlement exception via operational API or internal console.
3. Execute provider status query before any retry (`QUERY_REQUIRED_BEFORE_RETRY`).
4. Hold liquidity reservation until `mayReleaseReservation` allows release.
5. Record recovery action with original transaction ref and evidence IDs.
6. Approve compensating transaction only with verified authority.

## Duplicate provider notification

1. Digest callback payload; reject duplicate without second payment.
2. Follow `DUPLICATE_NOTIFICATION` playbook in `provider-playbooks.ts`.

## Provider insolvency

1. Apply `PROVIDER_SUSPENSION` operational control with documentation.
2. Run PRISM treasury stress dashboard; escalate to human review.
3. Do not mint or infer guaranteed customer backing.

## Customer withdrawal transparency

Surface pending withdrawals, restricted funds, and exception status from `GET /api/v1/prism/withdrawals/transparency` (sandbox fixtures until durable BFF persistence qualifies).

## Release candidate evidence

After qualification, capture `releaseSha` from `GET /api/v1/prism/release-candidate/readiness`.