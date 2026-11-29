export type CryptoIncidentKind =
  | 'COMPROMISED_DEVICE_KEY'
  | 'COMPROMISED_RELAY_KEY'
  | 'COMPROMISED_INSTITUTIONAL_CREDENTIAL'
  | 'COMPROMISED_AGENT_CREDENTIAL'
  | 'SUSPECTED_CUSTODY_SIGNING_COMPROMISE'
  | 'COMPROMISED_VALIDATOR_KEY'
  | 'CRYPTOGRAPHIC_LIBRARY_VULNERABILITY'
  | 'UNEXPECTED_ALGORITHM_DEPRECATION';

export type IncidentRunbookStep = {
  readonly order: number;
  readonly action: string;
  readonly mustNot: string | null;
};

export type IncidentRunbook = {
  readonly kind: CryptoIncidentKind;
  readonly immediate: readonly IncidentRunbookStep[];
  readonly evidenceSeal: boolean;
};

export const CRYPTO_INCIDENT_RUNBOOKS: readonly IncidentRunbook[] = Object.freeze([
  {
    kind: 'COMPROMISED_DEVICE_KEY',
    evidenceSeal: true,
    immediate: [
      { order: 1, action: 'Revoke device messaging key via assurance REVOKED transition', mustNot: 'rotate custody keys silently' },
      { order: 2, action: 'Force NEXUS epoch commit and exclude device', mustNot: 'decrypt historical relay archives at relay' },
      { order: 3, action: 'Notify user out-of-band', mustNot: 'issue Execution Authority' },
    ],
  },
  {
    kind: 'COMPROMISED_RELAY_KEY',
    evidenceSeal: true,
    immediate: [
      { order: 1, action: 'Suspend relay operator credential', mustNot: 'grant financial execution' },
      { order: 2, action: 'Verify messages remain end-to-end opaque', mustNot: 'enable plaintext fallback' },
    ],
  },
  {
    kind: 'COMPROMISED_INSTITUTIONAL_CREDENTIAL',
    evidenceSeal: true,
    immediate: [
      { order: 1, action: 'Mark institutional signing key COMPROMISED → REVOKED', mustNot: 'alter native monetary supply' },
      { order: 2, action: 'Require governance-approved replacement ceremony', mustNot: 'silent principal change' },
    ],
  },
  {
    kind: 'COMPROMISED_AGENT_CREDENTIAL',
    evidenceSeal: true,
    immediate: [
      { order: 1, action: 'Revoke agent mandate token', mustNot: 'expose custody HSM material to agent runtime' },
      { order: 2, action: 'Seal Kernel REFUSE evidence', mustNot: 'post journals from agent path' },
    ],
  },
  {
    kind: 'SUSPECTED_CUSTODY_SIGNING_COMPROMISE',
    evidenceSeal: true,
    immediate: [
      { order: 1, action: 'HALT new custody signatures', mustNot: 'invalidate legitimate customer assets without governance' },
      { order: 2, action: 'Rotate via dual-control ceremony only', mustNot: 'expose historical private keys' },
    ],
  },
  {
    kind: 'COMPROMISED_VALIDATOR_KEY',
    evidenceSeal: true,
    immediate: [
      { order: 1, action: 'Slash and remove validator from active set per governance', mustNot: 'rollback chain history' },
      { order: 2, action: 'Historical blocks remain verifiable with DEPRECATED key', mustNot: 'universal validator key promotion' },
    ],
  },
  {
    kind: 'CRYPTOGRAPHIC_LIBRARY_VULNERABILITY',
    evidenceSeal: true,
    immediate: [
      { order: 1, action: 'Pin dependency and run secret scan + CI gates', mustNot: 'disable kernel gating' },
      { order: 2, action: 'Assess affected suites in CryptoSuite registry', mustNot: 'activate production LIVE_*' },
    ],
  },
  {
    kind: 'UNEXPECTED_ALGORITHM_DEPRECATION',
    evidenceSeal: true,
    immediate: [
      { order: 1, action: 'Move affected suite to VERIFY_ONLY', mustNot: 'downgrade required security controls' },
      { order: 2, action: 'Schedule coordinated hybrid migration per dependency graph', mustNot: 'lose ownership records' },
    ],
  },
]);

export function runbookFor(kind: CryptoIncidentKind): IncidentRunbook | undefined {
  return CRYPTO_INCIDENT_RUNBOOKS.find((row) => row.kind === kind);
}