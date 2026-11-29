# SFF3-054 Frontend integration (mobile and institutional)

## Source of truth

- Consumer orchestration: `services/api` Consumer BFF (`/api/v1/...`).
- Capability gating: `GET /api/v1/product/capabilities` and `GET /api/v1/me/capabilities`.
- Financial status labels: `GET /api/v1/product/financial-statuses`.
- Integration rules: `GET /api/v1/product/frontend-integration` (platform API) or `GET /api/v1/product/frontend-rules` (BFF).

## Mobile application

| Area | BFF routes | Notes |
|------|------------|-------|
| PRISM on-ramp | Existing `/api/v1/onramp/*` | Unchanged |
| PRISM off-ramp | `/api/v1/offramp/*` | New SFF3-054 dispatch; quotes are server authoritative |
| NEXUS identity | `GET /api/v1/nexus/identity` | Metadata only |
| NEXUS sync | `GET /api/v1/nexus/conversations/{id}/sync-metadata` | Ciphertext on client/relay; no plaintext via BFF |
| Payment approval | `POST /api/v1/nexus/payment-requests/preview-approval` | Independent review contract |
| Helios advisory | `GET /api/v1/helios/intelligence` | Advisory only |
| Agent mandates | Existing `/api/v1/agents/{id}/mandates` | Unchanged |

## Institutional dashboards

Use platform API ATLAS routes under `/api/v1/atlas/*` with institution sandbox bearer tokens and `X-Atlas-Institution-Id`.

## Accessibility and localization

See `ACCESSIBILITY_LOCALIZATION_NOTES` in `@solstice/sovereign-financial-fabric/product-apis`. Amounts are minor-unit strings; timestamps are UTC.

## Remaining frontend work

Mobile and institutional UI repositories are outside this monorepo. Wire the routes above; do not compute balances or prices locally.