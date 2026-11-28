# NEXUS implementation gap analysis

Machine matrix: [`nexus-gap-matrix.json`](./nexus-gap-matrix.json) (`SFF3-WP-041` … `SFF3-WP-060`).

**Canonical owners to extend:** `packages/events`, `services/api`, `packages/sunrey-exchange`, `packages/sunrey-sdk`, `packages/information-market`, `packages/economic-awareness-fabric`, `packages/sunrey-agent`.

**Signaling gap:** Domain event schema compatibility and webhook dead-letter operations need operational qualification; the abstractions exist (`event-fabric` capability) but not all surfaces route mutations through Kernel-gated accounts.

**API authority gap:** Public SDK/BFF `DevelopmentPlatform` paths remain split from `services/accounts` for some mutations (Phase A inventory). NEXUS hardening must converge HTTP entry points on the authorization spine.

**Strengths:** Intelligence layers (PEG, EAF, HIN, AI runtime) are structurally non-authoritative; Personal Economy Agent cannot import Execution Authority from agent package isolation rules.