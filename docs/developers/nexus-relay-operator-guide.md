# NEXUS relay operator guide

Third-party operators may run simulation-qualified relay nodes without SunRey custody keys, financial databases, or customer plaintext.

## Isolation guarantees

`describeThirdPartyRelayIsolation()` documents:

- No custody key access
- No financial database access
- Ciphertext envelope storage only

## Installation

Follow `DEFAULT_RELAY_OPERATOR_TOOLKIT_PLAN.installSteps` in the infrastructure release candidate package. Use `npm ci` at repository root and fixture operator identities from SEI simulation APIs.

## Configuration validation

Run `validateRelayOperatorConfiguration` before admitting a node. Fix any reported issues before joining the sandbox mesh.

## Multi-node sandbox

`createThreeRelaySandboxNetwork()` provisions three independently configured relay operator identities in-process. This is **simulated independence**, not geographic distribution.

See [sandbox deployment](../operations/sff3-048-nexus-sandbox-deployment.md).