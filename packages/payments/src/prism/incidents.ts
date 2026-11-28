import { createHash, randomUUID } from 'node:crypto';

import { quarantineLegacyUnsupportedAsset, type LegacyUnsupportedAssetRecord } from '@solstice/sunrey-chain/closed-native-economy';

import { PRISM_SFF3_019_REFERENCE, PRISM_SOVEREIGN_FIREWALL_SCHEMA } from './firewall-types.ts';

export type ProhibitedAssetIncident = {
  readonly schema: typeof PRISM_SOVEREIGN_FIREWALL_SCHEMA;
  readonly reference: typeof PRISM_SFF3_019_REFERENCE;
  readonly incidentId: string;
  readonly evidenceRef: string;
  readonly declaredSymbol: string;
  readonly declaredNetwork: string;
  readonly customerId: string;
  readonly creditedNative: false;
  readonly autoConverted: false;
  readonly isolated: true;
  readonly escalationWorkflow: 'OPERATIONS_RECOVERY_REVIEW';
  readonly quarantineRecord: LegacyUnsupportedAssetRecord;
};

export function handleProhibitedAssetIncident(input: {
  readonly customerId: string;
  readonly declaredSymbol: string;
  readonly declaredNetwork: string;
  readonly priorBalanceScaled?: string;
  readonly nowUtc: string;
}): ProhibitedAssetIncident {
  const incidentId = randomUUID();
  const quarantineRecord = quarantineLegacyUnsupportedAsset({
    recordId: `incident_${incidentId}`,
    customerId: input.customerId,
    declaredSymbol: input.declaredSymbol,
    declaredNetwork: input.declaredNetwork,
    priorBalanceScaled: input.priorBalanceScaled ?? '0',
    nowUtc: input.nowUtc,
  });
  const evidenceRef = createHash('sha256')
    .update(JSON.stringify({ incidentId, customerId: input.customerId, symbol: input.declaredSymbol }))
    .digest('hex');
  return Object.freeze({
    schema: PRISM_SOVEREIGN_FIREWALL_SCHEMA,
    reference: PRISM_SFF3_019_REFERENCE,
    incidentId,
    evidenceRef,
    declaredSymbol: input.declaredSymbol,
    declaredNetwork: input.declaredNetwork,
    customerId: input.customerId,
    creditedNative: false,
    autoConverted: false,
    isolated: true,
    escalationWorkflow: 'OPERATIONS_RECOVERY_REVIEW',
    quarantineRecord,
  });
}