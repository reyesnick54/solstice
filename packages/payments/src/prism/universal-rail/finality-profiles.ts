import type { FinalityCharacteristics } from './types.ts';

export type FinancialRailFinalityProfile = FinalityCharacteristics & {
  readonly profileId: string;
  readonly description: string;
};

export const FINALITY_PROFILES: Readonly<Record<string, FinancialRailFinalityProfile>> = Object.freeze({
  DOMESTIC_BATCH: Object.freeze({
    profileId: 'DOMESTIC_BATCH',
    description: 'Domestic ACH-like batch; reversible until submission cutoff.',
    irreversibleAfter: 'FINAL',
    provisionalWindowSeconds: null,
    fundingReversible: false,
  }),
  REAL_TIME: Object.freeze({
    profileId: 'REAL_TIME',
    description: 'Real-time network; generally irreversible after FINALIZED.',
    irreversibleAfter: 'FINAL',
    provisionalWindowSeconds: null,
    fundingReversible: false,
  }),
  CARD_FUNDING: Object.freeze({
    profileId: 'CARD_FUNDING',
    description: 'Card funding may chargeback; treat as provisional until confirmed.',
    irreversibleAfter: 'PROVISIONAL',
    provisionalWindowSeconds: 86_400,
    fundingReversible: true,
  }),
  INTERNATIONAL_CORRESPONDENT: Object.freeze({
    profileId: 'INTERNATIONAL_CORRESPONDENT',
    description: 'Correspondent transfer with return window.',
    irreversibleAfter: 'PROVISIONAL',
    provisionalWindowSeconds: 604_800,
    fundingReversible: false,
  }),
  FX_CONVERSION: Object.freeze({
    profileId: 'FX_CONVERSION',
    description: 'FX leg settles when provider books conversion.',
    irreversibleAfter: 'FINAL',
    provisionalWindowSeconds: null,
    fundingReversible: false,
  }),
  EXTERNAL_STABLECOIN_FIAT_REPORT: Object.freeze({
    profileId: 'EXTERNAL_STABLECOIN_FIAT_REPORT',
    description: 'External stablecoin transport; SunRey credits fiat only on provider-final fiat confirmation.',
    irreversibleAfter: 'FINAL',
    provisionalWindowSeconds: null,
    fundingReversible: false,
  }),
  MERCHANT_PAYOUT: Object.freeze({
    profileId: 'MERCHANT_PAYOUT',
    description: 'Merchant payout; return possible until settled.',
    irreversibleAfter: 'PROVISIONAL',
    provisionalWindowSeconds: 172_800,
    fundingReversible: false,
  }),
});

export function finalityProfileForClassification(
  classification: string,
): FinancialRailFinalityProfile {
  switch (classification) {
    case 'DOMESTIC_BANK_TRANSFER':
    case 'ACH_LIKE_PAYMENT_RAIL':
      return FINALITY_PROFILES.DOMESTIC_BATCH;
    case 'REAL_TIME_PAYMENT_NETWORK':
      return FINALITY_PROFILES.REAL_TIME;
    case 'CARD_FUNDING_PROVIDER':
      return FINALITY_PROFILES.CARD_FUNDING;
    case 'INTERNATIONAL_BANK_TRANSFER':
    case 'REGULATED_REMITTANCE_PROVIDER':
      return FINALITY_PROFILES.INTERNATIONAL_CORRESPONDENT;
    case 'FX_SETTLEMENT_PROVIDER':
      return FINALITY_PROFILES.FX_CONVERSION;
    case 'EXTERNAL_STABLECOIN_SETTLEMENT_PROVIDER':
      return FINALITY_PROFILES.EXTERNAL_STABLECOIN_FIAT_REPORT;
    case 'MERCHANT_PAYOUT_PROVIDER':
      return FINALITY_PROFILES.MERCHANT_PAYOUT;
    default:
      return FINALITY_PROFILES.DOMESTIC_BATCH;
  }
}