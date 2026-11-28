import type { CurrencyCode } from '../../../../domain/src/currency.ts';

import type { Iso20022MessageFamily } from '../iso20022/families.ts';
import type { Iso20022SchemaVersion } from '../iso20022/versions.ts';

export type InstitutionMessageProfile = {
  readonly institutionId: string;
  readonly displayName: string;
  readonly allowedCurrencies: readonly CurrencyCode[];
  readonly supportedFamilies: readonly Iso20022MessageFamily[];
  readonly preferredVersions: Readonly<Partial<Record<Iso20022MessageFamily, Iso20022SchemaVersion>>>;
  readonly requiresAmount: boolean;
  readonly requiresEndToEndId: boolean;
  readonly disallowIdenticalInstructionAndE2E: boolean;
  readonly mandatoryFields: readonly string[];
  readonly settlementInstructionNotes: string | null;
  readonly extraValidationNotes: string | null;
};

export type BuildInstitutionProfileInput = {
  readonly institutionId: string;
  readonly displayName: string;
  readonly allowedCurrencies: readonly CurrencyCode[];
  readonly supportedFamilies?: readonly Iso20022MessageFamily[];
  readonly preferredVersions?: Readonly<Partial<Record<Iso20022MessageFamily, Iso20022SchemaVersion>>>;
  readonly requiresAmount?: boolean;
  readonly requiresEndToEndId?: boolean;
  readonly disallowIdenticalInstructionAndE2E?: boolean;
  readonly mandatoryFields?: readonly string[];
  readonly settlementInstructionNotes?: string | null;
  readonly extraValidationNotes?: string | null;
};

export function freezeInstitutionProfile(input: BuildInstitutionProfileInput): InstitutionMessageProfile {
  return Object.freeze({
    institutionId: input.institutionId,
    displayName: input.displayName,
    allowedCurrencies: Object.freeze([...input.allowedCurrencies]),
    supportedFamilies: Object.freeze([...(input.supportedFamilies ?? [])]),
    preferredVersions: Object.freeze({ ...(input.preferredVersions ?? {}) }),
    requiresAmount: input.requiresAmount ?? true,
    requiresEndToEndId: input.requiresEndToEndId ?? true,
    disallowIdenticalInstructionAndE2E: input.disallowIdenticalInstructionAndE2E ?? true,
    mandatoryFields: Object.freeze([...(input.mandatoryFields ?? [])]),
    settlementInstructionNotes: input.settlementInstructionNotes ?? null,
    extraValidationNotes: input.extraValidationNotes ?? null,
  });
}