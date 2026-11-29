/**
 * Audit inventory for SFF3-045 — maps canonical owners reused by NEXUS M2M.
 */

export const M2M_AUDIT_INVENTORY = Object.freeze({
  machineEconomyIdentity: Object.freeze({
    owner: 'packages/sunrey-chain/src/machine-economy',
    reusedAs: 'machineEconomyIdentityRef on profiles',
  }),
  nexusSovereignEconomicIdentity: Object.freeze({
    owner: 'packages/identity/src/nexus',
    reusedAs: 'nexusEconomicIdentityRef on profiles',
  }),
  productiveEconomicGraph: Object.freeze({
    owner: 'packages/personal-economic-graph',
    reusedAs: 'pegNodeRef evidence integration',
  }),
  economicAwarenessFabric: Object.freeze({
    owner: 'packages/economic-awareness-fabric',
    reusedAs: 'normalized observation inputs (mayMint: false)',
  }),
  nexusEconomicMessageProtocol: Object.freeze({
    owner: 'packages/sovereign-financial-fabric/src/nexus/economic-message-protocol',
    reusedAs: 'EMP message type bridge for human/agent commerce',
  }),
  moonreyMonetaryPolicy: Object.freeze({
    owner: 'packages/sunrey-chain/src/economics',
    note: 'Machine messages never independently mint MR or SR',
  }),
});