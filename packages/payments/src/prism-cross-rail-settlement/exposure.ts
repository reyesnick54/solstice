import type { CrossRailSettlementLeg, FundingFinalityEvidence, UnresolvedExposureSnapshot } from './types.ts';
import { REVERSAL_EXPOSURE_CLASSIFICATIONS } from './taxonomy.ts';

const REVERSIBLE_EXPOSURE = new Set<string>([
  'CHARGEBACK_WINDOW',
  'RETURN_WINDOW',
  'PROVIDER_REVERSAL',
  'BLOCKCHAIN_REORG_RISK',
  'DISPUTE_PENDING',
]);

export function calculateCrossRailExposure(input: {
  readonly funding: readonly FundingFinalityEvidence[];
  readonly legs: readonly CrossRailSettlementLeg[];
}): UnresolvedExposureSnapshot {
  let totalUnresolved = 0n;
  let reversibleFunding = 0n;
  let irreversibleDownstream = 0n;
  const byCurrency: Record<string, bigint> = {};
  const byProvider: Record<string, bigint> = {};

  for (const row of input.funding) {
    if (row.reconciliationStatus !== 'MATCHED') {
      totalUnresolved += row.confirmedAmountMinor;
      const cur = row.currency;
      byCurrency[cur] = (byCurrency[cur] ?? 0n) + row.confirmedAmountMinor;
      byProvider[row.railProfileId] = (byProvider[row.railProfileId] ?? 0n) + row.confirmedAmountMinor;
      if (REVERSIBLE_EXPOSURE.has(row.reversalExposureClassification)) {
        reversibleFunding += row.confirmedAmountMinor;
      }
    }
  }

  for (const leg of input.legs) {
    if (leg.irreversible && leg.state !== 'RECONCILED' && leg.state !== 'FINALITY_OBSERVED') {
      irreversibleDownstream += leg.amountMinor;
    }
  }

  const netExposure =
    reversibleFunding > irreversibleDownstream ? reversibleFunding - irreversibleDownstream : 0n;

  const toStringMap = (src: Record<string, bigint>): Readonly<Record<string, string>> => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(src)) {
      out[k] = v.toString();
    }
    return Object.freeze(out);
  };

  return Object.freeze({
    totalUnresolvedMinor: totalUnresolved,
    byCurrency: toStringMap(byCurrency),
    byProvider: toStringMap(byProvider),
    reversibleFundingMinor: reversibleFunding,
    irreversibleDownstreamMinor: irreversibleDownstream,
    netExposureMinor: netExposure,
  });
}

export function assertNoUncoveredIrreversibleDelivery(
  exposure: UnresolvedExposureSnapshot,
  deliveryAmountMinor: bigint,
): { readonly allowed: boolean; readonly reason: string } {
  if (exposure.netExposureMinor === 0n) {
    return { allowed: true, reason: 'no_net_exposure' };
  }
  if (deliveryAmountMinor > exposure.netExposureMinor) {
    return { allowed: false, reason: 'uncovered_exposure_blocks_delivery' };
  }
  if (exposure.irreversibleDownstreamMinor > exposure.reversibleFundingMinor) {
    return { allowed: false, reason: 'irreversible_downstream_exceeds_reversible_funding' };
  }
  return { allowed: true, reason: 'within_covered_exposure' };
}

export const REVERSAL_EXPOSURE_TAXONOMY = REVERSAL_EXPOSURE_CLASSIFICATIONS;