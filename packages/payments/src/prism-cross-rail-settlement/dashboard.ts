import type { Clock } from '../../../config/src/clock.ts';
import type { ReconciliationStatus } from './taxonomy.ts';
import type {
  CrossRailOrchestrationRecord,
  OperationalExposureDashboard,
  FundingFinalityEvidence,
} from './types.ts';
import { calculateCrossRailExposure } from './exposure.ts';

export function buildOperationalExposureDashboard(input: {
  readonly clock: Clock;
  readonly orchestrations: readonly CrossRailOrchestrationRecord[];
}): OperationalExposureDashboard {
  const fundsPending: Record<string, bigint> = {};
  const provisional: Record<string, bigint> = {};
  const restricted: Record<string, bigint> = {};
  const reversal: Record<string, bigint> = {};
  const providerRisk: Record<string, { exposure: bigint; exceptions: number }> = {};
  const reconciliation: Record<string, ReconciliationStatus> = {};
  let unresolvedCrossRail = 0;
  let nativePending = 0;

  const accumulate = (map: Record<string, bigint>, currency: string, amount: bigint): void => {
    map[currency] = (map[currency] ?? 0n) + amount;
  };

  for (const orch of input.orchestrations) {
    if (orch.status === 'EXCEPTION' || orch.status === 'ACTIVE') {
      unresolvedCrossRail += 1;
    }
    for (const leg of orch.graph.legs) {
      if (
        leg.kind === 'CUSTODY_NATIVE' ||
        leg.kind === 'CHAIN_SETTLEMENT'
      ) {
        if (leg.state === 'PENDING' || leg.state === 'SUBMITTED' || leg.state === 'CONFIRMED_PROVISIONAL') {
          nativePending += 1;
        }
      }
    }
    const exposure = calculateCrossRailExposure({
      funding: orch.fundingEvidence,
      legs: orch.graph.legs,
    });
    for (const [cur, amt] of Object.entries(exposure.byCurrency)) {
      accumulate(fundsPending, cur, BigInt(amt));
    }
    for (const row of orch.fundingEvidence) {
      tagFundingRow(row, { provisional, restricted, reversal, providerRisk, reconciliation });
    }
  }

  const toStr = (m: Record<string, bigint>): Readonly<Record<string, string>> => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(m)) {
      out[k] = v.toString();
    }
    return Object.freeze(out);
  };

  const providerOut: OperationalExposureDashboard['providerRisk'] = Object.freeze(
    Object.fromEntries(
      Object.entries(providerRisk).map(([k, v]) => [
        k,
        Object.freeze({ exposureMinor: v.exposure.toString(), openExceptions: v.exceptions }),
      ]),
    ),
  );

  return Object.freeze({
    asOf: input.clock.now(),
    fundsPendingFinalityMinor: toStr(fundsPending),
    provisionalFiatCreditsMinor: toStr(provisional),
    restrictedFundsMinor: toStr(restricted),
    reversalExposureMinor: toStr(reversal),
    unresolvedCrossRailCount: unresolvedCrossRail,
    nativeAssetsPendingDelivery: nativePending,
    providerRisk: providerOut,
    reconciliationStatus: Object.freeze({ ...reconciliation }),
  });
}

function tagFundingRow(
  row: FundingFinalityEvidence,
  buckets: {
    readonly provisional: Record<string, bigint>;
    readonly restricted: Record<string, bigint>;
    readonly reversal: Record<string, bigint>;
    readonly providerRisk: Record<string, { exposure: bigint; exceptions: number }>;
    readonly reconciliation: Record<string, ReconciliationStatus>;
  },
): void {
  const cur = row.currency;
  const amt = row.confirmedAmountMinor;
  if (row.observedFinalityClassification === 'PROVISIONAL_CREDIT') {
    buckets.provisional[cur] = (buckets.provisional[cur] ?? 0n) + amt;
  }
  if (row.releasePolicy === 'RESTRICTED_PROVISIONAL') {
    buckets.restricted[cur] = (buckets.restricted[cur] ?? 0n) + amt;
  }
  if (
    row.reversalExposureClassification !== 'NONE' &&
    row.reversalExposureClassification !== 'COLLATERAL_COVERED'
  ) {
    buckets.reversal[cur] = (buckets.reversal[cur] ?? 0n) + amt;
  }
  const pr = buckets.providerRisk[row.railProfileId] ?? { exposure: 0n, exceptions: 0 };
  buckets.providerRisk[row.railProfileId] = {
    exposure: pr.exposure + (row.reconciliationStatus === 'MATCHED' ? 0n : amt),
    exceptions: pr.exceptions + (row.reconciliationStatus === 'EXCEPTION' ? 1 : 0),
  };
  buckets.reconciliation[row.fundingTransactionId] = row.reconciliationStatus;
}