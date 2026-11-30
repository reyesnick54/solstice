import { createHash } from 'node:crypto';

export const ECONOMIC_CLAIM_SOURCE_KINDS = [
  'MACHINE_TELEMETRY',
  'COMMERCIAL_INVOICE',
  'CAPACITY_RESERVATION',
  'DELIVERY_ATTESTATION',
  'PAYMENT',
  'SETTLEMENT_CERTIFICATE',
  'EXTERNAL_OBSERVATION',
] as const;

export type EconomicClaimSourceKind = (typeof ECONOMIC_CLAIM_SOURCE_KINDS)[number];

export type EconomicClaimObservation = {
  readonly sourceKind: EconomicClaimSourceKind;
  readonly sourceRef: string;
  readonly underlyingActivityRef: string;
  readonly observedAt: string;
};

export function fingerprintUnderlyingEconomicActivity(activityRef: string): string {
  return createHash('sha256').update(`sunrey.sff3.claim.v1:${activityRef}`).digest('hex');
}

export class InMemoryEconomicClaimDeduplicationRegistry {
  private readonly byFingerprint = new Map<string, EconomicClaimObservation>();

  register(observation: EconomicClaimObservation): { readonly accepted: boolean; readonly duplicateOf?: string } {
    const fingerprint = fingerprintUnderlyingEconomicActivity(observation.underlyingActivityRef);
    const existing = this.byFingerprint.get(fingerprint);
    if (existing) {
      return Object.freeze({ accepted: false, duplicateOf: existing.sourceRef });
    }
    this.byFingerprint.set(fingerprint, Object.freeze({ ...observation }));
    return Object.freeze({ accepted: true });
  }

  count(): number {
    return this.byFingerprint.size;
  }
}

export function validateNoDoubleCount(
  observations: readonly EconomicClaimObservation[],
): { readonly ok: boolean; readonly duplicates: readonly string[] } {
  const registry = new InMemoryEconomicClaimDeduplicationRegistry();
  const duplicates: string[] = [];
  for (const obs of observations) {
    const result = registry.register(obs);
    if (!result.accepted) {
      duplicates.push(obs.sourceRef);
    }
  }
  return Object.freeze({ ok: duplicates.length === 0, duplicates: Object.freeze(duplicates) });
}