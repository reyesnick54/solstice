/**
 * MLS (RFC 9420) library evaluation for NEXUS — engineering record only.
 * Selection does not activate live interop until independently assessed.
 */
export const MLS_LIBRARY_EVALUATION = Object.freeze({
  evaluatedAt: '2026-11-29T00:00:00.000Z',
  targetStandard: 'RFC 9420 (MLS)',
  selectedForRuntime: 'SUNREY_NEXUS_MLS_SIMULATION_V1',
  claimsFullMlsCompliance: false,
  candidates: Object.freeze([
    {
      id: 'openmls',
      ecosystem: 'Rust (wirefi/openmls)',
      maturity: 'REVIEWED_REFERENCE',
      interop: 'STRONG_IN_NATIVE_TARGETS',
      nodeBackendFit: 'BLOCKED',
      blocker:
        'No first-party, CI-stable Node/WASM binding with RFC 9420 test-vector parity in this monorepo; would require audited native addon or WASM packaging.',
    },
    {
      id: 'ping-openmls-sdk',
      ecosystem: 'Rust via WASM / React Native',
      maturity: 'ACTIVE_THIRD_PARTY',
      interop: 'CLAIMS_OPENMLS',
      nodeBackendFit: 'PARTIAL',
      blocker:
        'Third-party SDK lifecycle and supply-chain review not complete; mobile-first packaging; not wired into SunRey Kernel/identity gates.',
    },
    {
      id: 'openmls-wasm',
      ecosystem: 'WASM experimental',
      maturity: 'EXPERIMENTAL',
      interop: 'INCOMPLETE',
      nodeBackendFit: 'BLOCKED',
      blocker: 'Explicitly pre-production; missing continuous interop harness in repository CI.',
    },
  ]),
  simulationCipherSuite: Object.freeze({
    id: 'SUNREY_NEXUS_MLS_SIMULATION_V1',
    kdf: 'HKDF-SHA256',
    aead: 'AES-256-GCM',
    signature: 'ECDSA-P256-SHA256',
    groupSecretEvolution: 'EPOCH_HKDF_ROTATION_ON_COMMIT',
    notes:
      'MLS-shaped group state machine and wire disciplines for simulation and adversarial tests. Wire format is not byte-compatible with RFC 9420 until a reviewed OpenMLS binding is integrated.',
  }),
  forwardSecrecy: Object.freeze({
    property: 'EPOCH_BOUNDED',
    assumption:
      'Prior epoch application keys are zeroized on commit when endpoints honor state persistence rules.',
    limitation: 'Compromised long-lived device messaging keys before rotation void epoch guarantees.',
  }),
  postCompromiseSecurity: Object.freeze({
    property: 'PARTIAL_EPOCH_REFRESH',
    assumption: 'Successful membership removal commits rotate epoch secrets for remaining members.',
    limitation: 'Does not provide MLS TreeKEM PCS; not equivalent to full RFC 9420 PCS until OpenMLS integration.',
  }),
});