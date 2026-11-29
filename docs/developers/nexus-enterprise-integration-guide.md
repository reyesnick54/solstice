# NEXUS guide — enterprise software developers

Use `@solstice/sunrey-sdk/nexus-developer` for EMP validation, sovereign inbox client surfaces, and protocol negotiation.

1. Enroll SEI communication credentials via `@solstice/identity/nexus` (companion to this SDK package).
2. Initialize `NexusDeveloperClient` (refuses insecure protocol downgrade).
3. Validate enterprise invoices with `NexusEmpSdk.validateMessage`.
4. Route payment authorization through PEI and Kernel — never through unrestricted SDK mutators.

OpenAPI: `api/sunrey-nexus-sovereign-inbox-v1.openapi.yaml`.