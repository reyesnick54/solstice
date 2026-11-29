import { EXPOSURE_CATEGORIES, type ExposureCategory } from './taxonomy.ts';
import type { AggregatedExposure, RawExposureLine } from './types.ts';

function emptyCategoryMap(): Record<ExposureCategory, bigint> {
  const out = {} as Record<ExposureCategory, bigint>;
  for (const key of Object.values(EXPOSURE_CATEGORIES)) {
    out[key] = 0n;
  }
  return out;
}

export function aggregateTreasuryExposures(lines: readonly RawExposureLine[]): AggregatedExposure {
  const seen = new Set<string>();
  const byCategory = emptyCategoryMap();
  const byCurrency: Record<string, bigint> = {};
  const uncertain = new Set<ExposureCategory>();
  let totalCorporate = 0n;

  for (const line of lines) {
    if (seen.has(line.dedupeKey)) {
      continue;
    }
    seen.add(line.dedupeKey);
    byCategory[line.category] += line.exposureMinor;
    byCurrency[line.currency] = (byCurrency[line.currency] ?? 0n) + line.exposureMinor;
    totalCorporate += line.exposureMinor;
    if (line.uncertain) {
      uncertain.add(line.category);
    }
  }

  return Object.freeze({
    byCategory: Object.freeze({ ...byCategory }),
    byCurrency: Object.freeze({ ...byCurrency }),
    totalCorporateMinor: totalCorporate,
    dedupeKeys: Object.freeze([...seen]),
    uncertainCategories: Object.freeze([...uncertain]),
  });
}

export function buildTreasuryExposureStateFromLines(input: {
  readonly legalEntityId: string;
  readonly currency: string;
  readonly asOf: string;
  readonly lines: readonly RawExposureLine[];
  readonly customerSegregatedObligationsMinor: bigint;
  readonly evidenceFreshnessMs: number;
}): import('./types.ts').TreasuryExposureState {
  const agg = aggregateTreasuryExposures(input.lines);
  const cat = agg.byCategory;
  return Object.freeze({
    legalEntityId: input.legalEntityId,
    currency: input.currency,
    asOf: input.asOf,
    nativeAssetExposureMinor: cat.NATIVE_CRYPTO_MARKET + cat.NATIVE_CUSTODY,
    availableCorporateCashMinor: cat.FIAT_ACCOUNT,
    reservedCorporateCashMinor: cat.PENDING_SETTLEMENT_CAPSULE,
    marketMakingCapitalMinor: cat.MARKET_MAKING_MANDATE,
    institutionalSettlementExposureMinor: cat.INSTITUTIONAL_SETTLEMENT,
    externalPaymentProviderExposureMinor: cat.PAYMENT_PROVIDER + cat.EXTERNAL_STABLECOIN_PROVIDER,
    pendingSettlementObligationsMinor: cat.PENDING_SETTLEMENT_CAPSULE,
    counterpartyConcentrationMinor: cat.LIQUIDITY_PROVIDER,
    currencyMismatchExposureMinor: 0n,
    nativeAssetInventoryExposureMinor: cat.NATIVE_CUSTODY,
    reversalChargebackExposureMinor: 0n,
    restrictedFundsMinor: 0n,
    unresolvedReconciliationExposureMinor: cat.RECONCILIATION_EXCEPTION,
    evidenceFreshnessMs: input.evidenceFreshnessMs,
    customerSegregatedObligationsMinor: input.customerSegregatedObligationsMinor,
    customerAssetsExcludedFromCorporateCapital: true,
    simulationOnly: true,
  });
}