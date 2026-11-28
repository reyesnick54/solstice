import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import type { Money } from '../../../money/src/money.ts';

import type { Iso20022MessageFamily } from './iso20022/families.ts';
import type { Iso20022SchemaVersion } from './iso20022/versions.ts';

export const INSTITUTIONAL_MESSAGE_SCHEMA_VERSION = 'atlas-ifm/1' as const;
export type InstitutionalMessageSchemaVersion = typeof INSTITUTIONAL_MESSAGE_SCHEMA_VERSION;

/** Canonical institutional financial message (IFM). Provider-neutral. */
export type InstitutionalFinancialMessage = {
  readonly messageId: string;
  readonly institutionId: string;
  readonly instructionId: string | null;
  readonly endToEndId: string | null;
  readonly debtorReference: string | null;
  readonly creditorReference: string | null;
  readonly amount: Money | null;
  readonly currency: CurrencyCode | null;
  readonly requestedExecutionDate: string | null;
  readonly settlementReferences: readonly string[];
  readonly remittanceInformation: string | null;
  readonly regulatoryMetadata: Readonly<Record<string, string>>;
  readonly createdAt: UtcInstant;
  readonly messageSchemaVersion: InstitutionalMessageSchemaVersion;
  readonly sourceEvidenceRef: string | null;
  readonly isoFamily: Iso20022MessageFamily | null;
  readonly isoVersion: Iso20022SchemaVersion | null;
  readonly originalPayloadSha256: string | null;
  readonly lineageParentMessageId: string | null;
};

export type BuildInstitutionalFinancialMessageInput = {
  readonly messageId: string;
  readonly institutionId: string;
  readonly instructionId?: string | null;
  readonly endToEndId?: string | null;
  readonly debtorReference?: string | null;
  readonly creditorReference?: string | null;
  readonly amount?: Money | null;
  readonly currency?: CurrencyCode | null;
  readonly requestedExecutionDate?: string | null;
  readonly settlementReferences?: readonly string[];
  readonly remittanceInformation?: string | null;
  readonly regulatoryMetadata?: Readonly<Record<string, string>>;
  readonly createdAt: UtcInstant;
  readonly sourceEvidenceRef?: string | null;
  readonly isoFamily?: Iso20022MessageFamily | null;
  readonly isoVersion?: Iso20022SchemaVersion | null;
  readonly originalPayloadSha256?: string | null;
  readonly lineageParentMessageId?: string | null;
};

export function freezeInstitutionalFinancialMessage(
  input: BuildInstitutionalFinancialMessageInput,
): InstitutionalFinancialMessage {
  return Object.freeze({
    messageId: input.messageId,
    institutionId: input.institutionId,
    instructionId: input.instructionId ?? null,
    endToEndId: input.endToEndId ?? null,
    debtorReference: input.debtorReference ?? null,
    creditorReference: input.creditorReference ?? null,
    amount: input.amount ?? null,
    currency: input.currency ?? null,
    requestedExecutionDate: input.requestedExecutionDate ?? null,
    settlementReferences: Object.freeze([...(input.settlementReferences ?? [])]),
    remittanceInformation: input.remittanceInformation ?? null,
    regulatoryMetadata: Object.freeze({ ...(input.regulatoryMetadata ?? {}) }),
    createdAt: input.createdAt,
    messageSchemaVersion: INSTITUTIONAL_MESSAGE_SCHEMA_VERSION,
    sourceEvidenceRef: input.sourceEvidenceRef ?? null,
    isoFamily: input.isoFamily ?? null,
    isoVersion: input.isoVersion ?? null,
    originalPayloadSha256: input.originalPayloadSha256 ?? null,
    lineageParentMessageId: input.lineageParentMessageId ?? null,
  });
}