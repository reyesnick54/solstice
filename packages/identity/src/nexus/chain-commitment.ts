import { createHash } from 'node:crypto';

import type { SovereignEconomicIdentity } from './types.ts';

const SEI_COMMITMENT_DOMAIN = 'SFF_NEXUS_ECONOMIC_MESSAGE_V1';

/**
 * On-chain anchor exposes commitment only — never raw identity or contact graph.
 */
export function seiCredentialCommitment(sei: SovereignEconomicIdentity): string {
  const canonical = [
    SEI_COMMITMENT_DOMAIN,
    sei.identityId,
    sei.pseudonymousCommunicationId,
    sei.actorClassification,
    String(sei.keyVersion),
    sei.credentialExpiresAt,
  ].join('|');
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export function commitmentSafeForChainAnchor(commitment: string, rawFields: Record<string, unknown>): boolean {
  const forbidden = ['email', 'phone', 'legalName', 'governmentId', 'contactGraph', 'messageMetadata'];
  for (const key of forbidden) {
    if (key in rawFields) {
      return false;
    }
  }
  return /^[0-9a-f]{64}$/i.test(commitment);
}