import { sffObjectSchema, SFF_PROTOCOL_VERSION } from '../version.ts';
import type { PrivacyClass } from '../privacy/classification.ts';

export type EconomicCorrelationBundle = {
  readonly schema: string;
  readonly protocolVersion: typeof SFF_PROTOCOL_VERSION;
  readonly bundleId: string;
  readonly economicMessageId: string;
  readonly userOrAgentIntentId: string;
  readonly financialAuthorizationId: string | null;
  readonly reservationId: string | null;
  readonly executionId: string | null;
  readonly externalSettlementId: string | null;
  readonly accountingEntryIds: readonly string[];
  readonly evidenceIds: readonly string[];
  readonly finalReceiptId: string | null;
  readonly privacyClass: PrivacyClass;
  readonly createdAt: string;
};

export function createCorrelationBundle(
  input: Omit<EconomicCorrelationBundle, 'schema' | 'protocolVersion' | 'privacyClass'> & {
    privacyClass?: PrivacyClass;
  },
): EconomicCorrelationBundle {
  return Object.freeze({
    schema: sffObjectSchema('correlation-bundle'),
    protocolVersion: SFF_PROTOCOL_VERSION,
    privacyClass: input.privacyClass ?? 'INSTITUTIONAL_CONFIDENTIAL',
    ...input,
  });
}