/**
 * ReyBeam structural isolation (Wave 0).
 *
 * Contracts and domain vocabulary only. Transport is observation and
 * handoff state — not economic authority, not ledger posting, not live I/O.
 */

export const REYBEAM_ISOLATION = Object.freeze({
  owner: 'packages/reybeam',
  boundedContextId: 'REYBEAM',
  capability: 'sunrey-reybeam-offline-transfer',
  financialStateMutation: false,
  executionAuthorityRequired: false,
  kernelAuthorizationRequired: false,
  issuesExecutionAuthority: false,
  authorizesLedgerPosting: false,
  liveTransportImplemented: false,
  productionActivated: false,
  doesNotReplace: Object.freeze([
    'Compliance Kernel',
    'Execution Authority',
    'Ledger',
    'Evidence Vault',
    'Money primitive',
  ]),
  forbiddenCompetingPackages: Object.freeze([
    'packages/reybeam-v2',
    'packages/rey-beam',
    'packages/offline-transfer',
    'packages/beam-ledger',
    'packages/beam-transport-v2',
  ]),
});