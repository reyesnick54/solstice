import type { InstitutionalReconciliationProfile } from './types.ts';

const DEFAULT_CRITERIA = Object.freeze([
  'EXACT_TRANSACTION_ID',
  'AUTHENTICATED_PROVIDER_REFERENCE',
  'SETTLEMENT_INSTRUCTION_REFERENCE',
  'CORRELATION_IDENTIFIER',
  'AMOUNT_AND_CURRENCY',
  'TIMING_WINDOW',
  'COUNTERPARTY_EVIDENCE',
] as const);

export function freezeInstitutionalReconciliationProfile(
  input: InstitutionalReconciliationProfile,
): InstitutionalReconciliationProfile {
  return Object.freeze({
    ...input,
    accountRefs: Object.freeze([...input.accountRefs]),
    currencies: Object.freeze([...input.currencies]),
    expectedSourceSystems: Object.freeze([...input.expectedSourceSystems]),
    matchingCriteria: Object.freeze([...input.matchingCriteria]),
    nativeAssetExactMatch: true as const,
  });
}

export function simulationInstitutionReconciliationProfile(institutionId: string): InstitutionalReconciliationProfile {
  return freezeInstitutionalReconciliationProfile({
    profileId: `rec-profile:${institutionId}`,
    institutionId,
    accountRefs: Object.freeze([`acct-${institutionId}-primary`]),
    currencies: Object.freeze(['USD', 'GBP', 'EUR', 'SUNREY', 'MOONREY']),
    expectedSourceSystems: Object.freeze([
      'UNIVERSAL_LEDGER',
      'BANK_STATEMENT',
      'PAYMENT_PROVIDER',
      'PAYMENT_INSTRUCTION',
      'SETTLEMENT_INSTRUCTION',
      'CUSTODY',
      'EXCHANGE_SETTLEMENT',
      'NATIVE_BLOCKCHAIN',
      'WALLET_ACTIVITY',
      'FX_QUOTE',
      'FX_EXECUTION',
      'SETTLEMENT_CERTIFICATE',
      'SUPPORTING_EVIDENCE',
    ]),
    settlementLagMs: 86_400_000,
    matchingCriteria: DEFAULT_CRITERIA,
    amountToleranceMinor: null,
    nativeAssetExactMatch: true,
    requiredFrequencyMs: 3_600_000,
    escalationPolicyId: 'escalation:institutional-default',
    materialityThresholdMinor: 1_000_000n,
    institutionalPolicyRef: 'impc:simulation-default',
  });
}

export function profileCoversRecord(
  profile: InstitutionalReconciliationProfile,
  record: { readonly institutionId: string; readonly currency: string; readonly accountRef: string | null },
): boolean {
  if (record.institutionId !== profile.institutionId) {
    return false;
  }
  if (!profile.currencies.includes(record.currency)) {
    return false;
  }
  if (record.accountRef && profile.accountRefs.length > 0 && !profile.accountRefs.includes(record.accountRef)) {
    return false;
  }
  return true;
}