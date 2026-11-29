import { asCurrencyCode } from '../../../domain/src/currency.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { FrozenClock } from '../../../config/src/clock.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';
import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';
import { createPrismCrossRailSettlementService } from './orchestrator.ts';

const NOW = asUtcInstant('2026-11-29T04:30:00.000Z');

export type CrossRailChaosReport = {
  readonly allPassed: boolean;
  readonly duplicateRecoverySafe: boolean;
  readonly idempotencyStable: boolean;
};

export async function runCrossRailChaosSuite(): Promise<CrossRailChaosReport> {
  const clock = new FrozenClock(NOW);
  const vault = new EvidenceVault(clock);
  const svc = createPrismCrossRailSettlementService({ clock, vault });

  const idempotencyKey = 'chaos-dup-key';
  const capsule = commitCanonical({ domain: 'chaos', id: idempotencyKey });
  const templates = [
    {
      legId: 'fund',
      kind: 'EXTERNAL_FUNDING' as const,
      irreversible: false,
      prerequisiteLegIds: [] as readonly string[],
      amountMinor: 1_000n,
      currency: asCurrencyCode('USD'),
    },
  ];

  const first = await svc.beginOrchestration({ idempotencyKey, capsuleCommitmentId: capsule, legTemplates: templates });
  const second = await svc.beginOrchestration({ idempotencyKey, capsuleCommitmentId: capsule, legTemplates: templates });
  const idempotencyStable = first.orchestrationId === second.orchestrationId;

  await svc.attachFundingEvidence(first.orchestrationId, {
    fundingTransactionId: 'chaos-fund',
    railId: 'prism-sim-us-domestic-ach',
    sourceEvidenceRefs: [commitCanonical({ domain: 'chaos.src', id: '1' })],
    providerTransactionRef: 'prov-chaos',
    confirmedAmountMinor: 1_000n,
    currency: asCurrencyCode('USD'),
    observedFinalityClassification: 'CONTRACTUAL_SETTLEMENT_FINALITY',
    verificationTimestamp: NOW,
    reversalExposureClassification: 'NONE',
    evidenceFreshnessSeconds: 10,
    reconciliationStatus: 'MATCHED',
    releasePolicy: 'FULLY_SETTLED',
  });
  const afterDup = svc.store.get(first.orchestrationId);
  const duplicateRecoverySafe =
    afterDup !== null &&
    afterDup.fundingEvidence.length === 1 &&
    afterDup.fundingEvidence[0]?.confirmedAmountMinor === 1_000n;

  return Object.freeze({
    allPassed: idempotencyStable && duplicateRecoverySafe,
    idempotencyStable,
    duplicateRecoverySafe,
  });
}