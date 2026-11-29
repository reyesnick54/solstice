import { createHash } from 'node:crypto';

import type { MachineEconomicMessageEnvelope } from './types.ts';
import { telemetryDeduplicationKey } from './telemetry.ts';
import type { NormalizedMachineTelemetry } from './types.ts';

export type ProductiveClaimLedger = {
  readonly register: (claimKey: string) => boolean;
  readonly has: (claimKey: string) => boolean;
};

export function createProductiveClaimLedger(seedKeys: readonly string[] = []): ProductiveClaimLedger {
  const seen = new Set(seedKeys);
  return Object.freeze({
    register(claimKey) {
      if (seen.has(claimKey)) {
        return false;
      }
      seen.add(claimKey);
      return true;
    },
    has(claimKey) {
      return seen.has(claimKey);
    },
  });
}

export function economicMessageClaimKey(envelope: MachineEconomicMessageEnvelope): string {
  return createHash('sha256')
    .update(envelope.machineId)
    .update(envelope.messageType)
    .update(envelope.payloadCommitment)
    .update(envelope.nonce)
    .digest('hex');
}

export function registerTelemetryClaim(
  ledger: ProductiveClaimLedger,
  telemetry: NormalizedMachineTelemetry,
): { readonly accepted: boolean; readonly claimKey: string } {
  const claimKey = telemetryDeduplicationKey(telemetry);
  return { accepted: ledger.register(claimKey), claimKey };
}

export function registerEconomicMessageClaim(
  ledger: ProductiveClaimLedger,
  envelope: MachineEconomicMessageEnvelope,
): { readonly accepted: boolean; readonly claimKey: string } {
  const claimKey = economicMessageClaimKey(envelope);
  return { accepted: ledger.register(claimKey), claimKey };
}