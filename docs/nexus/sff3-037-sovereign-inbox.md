# SFF3-037 — NEXUS Sovereign Inbox

Simulation-only encrypted inbox under `packages/sovereign-financial-fabric/src/nexus/sovereign-inbox`.

## Authority boundaries

- Canonical identity, vault consent, and Kernel financial authority are unchanged.
- The inbox stores **ciphertext** on the relay path; plaintext remains on authorized endpoints.
- Message delivery state (`DELIVERED`, `OPENED`, `ACKNOWLEDGED`) is independent of financial instruction status (`PROPOSED`, `AUTHORIZED`, `SETTLED`, …).
- Helios requires an explicit `communicationPermissionRef`; a financial agent mandate does not grant inbox access.

## Multi-device sync

- New devices enroll with identity verification and an approving device.
- Historical message transfer is **opt-in** (`grantHistoryAccess`); newly enrolled devices do not automatically receive prior conversation keys.
- User-managed backups may bind to SunRey Vault only after explicit user authorization.

## Forward secrecy trade-off

Historical backup or device-to-device recovery requires retaining wrapping keys or user export; that improves recoverability at the cost of weaker forward secrecy for transferred history.

## HTTP surfaces

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/nexus/inbox/capabilities` | Capability discovery |
| `POST` | `/api/v1/nexus/inbox` | Create inbox (authenticated) |
| `GET` | `/api/v1/nexus/inbox/:inboxId` | Inbox metadata |
| `POST` | `/api/v1/nexus/inbox/:inboxId/sync` | Device sync delta |
| `GET` | `/api/v1/nexus/inbox/demo/scenarios` | Sandbox scenarios A–M |

SDK: `packages/sunrey-sdk/src/nexus-sovereign-inbox`.

## Sandbox scenarios

Run `runSovereignInboxSandboxScenarios()` or `GET /api/v1/nexus/inbox/demo/scenarios` for offline delivery, sync, enrollment, revocation, Helios denial, attachment rejection, and mandatory evidence retention checks.