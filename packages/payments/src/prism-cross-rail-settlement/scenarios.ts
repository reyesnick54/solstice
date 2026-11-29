import { asCurrencyCode } from '../../../domain/src/currency.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { FrozenClock } from '../../../config/src/clock.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';
import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';
import { buildFundingFinalityEvidence } from './funding-evidence.ts';
import { evaluateFundingEligibility } from './eligibility.ts';
import { deriveFundingReleasePolicy } from './release-policies.ts';
import { createPrismCrossRailSettlementService } from './orchestrator.ts';
import type { BuildFundingEvidenceInput } from './funding-evidence.ts';

const NOW = asUtcInstant('2026-11-29T04:00:00.000Z');

export type CrossRailScenarioResult = {
  readonly id: string;
  readonly title: string;
  readonly passed: boolean;
  readonly detail: string;
};

export type CrossRailScenarioSuiteReport = {
  readonly allPassed: boolean;
  readonly scenarios: readonly CrossRailScenarioResult[];
};

function baseEvidence(
  overrides: Partial<BuildFundingEvidenceInput> & Pick<BuildFundingEvidenceInput, 'fundingTransactionId' | 'railId'>,
): BuildFundingEvidenceInput {
  return {
    sourceEvidenceRefs: [commitCanonical({ domain: 'sim.source', id: overrides.fundingTransactionId })],
    providerTransactionRef: `prov-${overrides.fundingTransactionId}`,
    externalBlockchainRef: null,
    confirmedAmountMinor: 10_000n,
    currency: asCurrencyCode('USD'),
    observedFinalityClassification: 'PROVIDER_CONFIRMATION',
    verificationTimestamp: NOW,
    reversalExposureClassification: 'NONE',
    evidenceFreshnessSeconds: 30,
    reconciliationStatus: 'PENDING',
    releasePolicy: 'RESTRICTED_PROVISIONAL',
    ...overrides,
  };
}

export async function runPrismCrossRailScenarioSuite(): Promise<CrossRailScenarioSuiteReport> {
  const clock = new FrozenClock(NOW);
  const vault = new EvidenceVault(clock);
  const svc = createPrismCrossRailSettlementService({ clock, vault });
  const scenarios: CrossRailScenarioResult[] = [];

  const scenario = (id: string, title: string, run: () => Promise<void> | void): Promise<void> =>
    Promise.resolve()
      .then(run)
      .then(() => {
        scenarios.push({ id, title, passed: true, detail: 'ok' });
      })
      .catch((err: unknown) => {
        scenarios.push({
          id,
          title,
          passed: false,
          detail: err instanceof Error ? err.message : String(err),
        });
      });

  await scenario('A', 'Bank-funded native purchase with verified fiat settlement', async () => {
    const orch = await svc.beginOrchestration({
      idempotencyKey: 'scn-a',
      capsuleCommitmentId: commitCanonical({ domain: 'capsule', scn: 'A' }),
      legTemplates: [
        {
          legId: 'fund',
          kind: 'EXTERNAL_FUNDING',
          irreversible: false,
          prerequisiteLegIds: [],
          amountMinor: 50_000n,
          currency: asCurrencyCode('USD'),
        },
        {
          legId: 'native-buy',
          kind: 'CUSTODY_NATIVE',
          irreversible: true,
          prerequisiteLegIds: ['fund'],
          amountMinor: 50_000n,
          currency: asCurrencyCode('USD'),
        },
      ],
    });
    await svc.attachFundingEvidence(orch.orchestrationId, baseEvidence({
      fundingTransactionId: 'ftx-a',
      railId: 'prism-sim-us-domestic-ach',
      observedFinalityClassification: 'CONTRACTUAL_SETTLEMENT_FINALITY',
      reconciliationStatus: 'MATCHED',
      releasePolicy: 'FULLY_SETTLED',
    }));
    const decision = svc.evaluateAction(orch.orchestrationId, 'ftx-a', 'NATIVE_ASSET_PURCHASE');
    if (!decision.permitted) {
      throw new Error('expected purchase permitted');
    }
    const fundLeg = await svc.attemptIrreversibleLeg(orch.orchestrationId, 'fund');
    if (!fundLeg.permitted) {
      throw new Error(fundLeg.reason);
    }
    const leg = await svc.attemptIrreversibleLeg(orch.orchestrationId, 'native-buy');
    if (!leg.permitted) {
      throw new Error(leg.reason);
    }
  });

  await scenario('B', 'Stablecoin-funded purchase with delayed fiat conversion', async () => {
    const evidence = buildFundingFinalityEvidence(baseEvidence({
      fundingTransactionId: 'ftx-b',
      railId: 'prism-sim-stablecoin-fiat-bridge',
      observedFinalityClassification: 'PROVISIONAL_CREDIT',
      externalBlockchainRef: '0xsim:abc',
      reversalExposureClassification: 'DISPUTE_PENDING',
      reconciliationStatus: 'PENDING',
    }));
    const purchase = evaluateFundingEligibility('NATIVE_ASSET_PURCHASE', evidence);
    if (purchase.permitted) {
      throw new Error('purchase must wait for fiat conversion finality');
    }
  });

  await scenario('C', 'Card-funded purchase subject to chargeback risk', async () => {
    const evidence = buildFundingFinalityEvidence(baseEvidence({
      fundingTransactionId: 'ftx-c',
      railId: 'prism-sim-card-funding',
      observedFinalityClassification: 'PROVISIONAL_CREDIT',
      reversalExposureClassification: 'CHARGEBACK_WINDOW',
      releasePolicy: 'RESTRICTED_PROVISIONAL',
    }));
    const delivery = evaluateFundingEligibility('NATIVE_ASSET_DELIVERY', evidence);
    if (delivery.permitted) {
      throw new Error('chargeback exposure blocks delivery');
    }
    const display = evaluateFundingEligibility('FIAT_BALANCE_DISPLAY', evidence);
    if (!display.permitted) {
      throw new Error('provisional may display restricted balance');
    }
  });

  await scenario('D', 'Native asset sale followed by international bank payout', async () => {
    const orch = await svc.beginOrchestration({
      idempotencyKey: 'scn-d',
      capsuleCommitmentId: commitCanonical({ domain: 'capsule', scn: 'D' }),
      legTemplates: [
        {
          legId: 'sell',
          kind: 'CHAIN_SETTLEMENT',
          irreversible: true,
          prerequisiteLegIds: [],
          amountMinor: 20_000n,
          currency: asCurrencyCode('EUR'),
        },
        {
          legId: 'payout',
          kind: 'EXTERNAL_PAYOUT',
          irreversible: true,
          prerequisiteLegIds: ['sell'],
          amountMinor: 20_000n,
          currency: asCurrencyCode('EUR'),
        },
      ],
    });
    const prereq = await svc.attemptIrreversibleLeg(orch.orchestrationId, 'payout');
    if (prereq.permitted) {
      throw new Error('payout blocked before sell leg finality');
    }
  });

  await scenario('E', 'External chain reorganization before required finality', async () => {
    await svc.raiseException(
      (await svc.beginOrchestration({
        idempotencyKey: 'scn-e',
        capsuleCommitmentId: commitCanonical({ domain: 'capsule', scn: 'E' }),
        legTemplates: [],
      })).orchestrationId,
      'REORG_BEFORE_FINALITY',
      5_000n,
    );
  });

  await scenario('F', 'Provider returns previously submitted funds', async () => {
    const orch = await svc.beginOrchestration({
      idempotencyKey: 'scn-f',
      capsuleCommitmentId: commitCanonical({ domain: 'capsule', scn: 'F' }),
      legTemplates: [],
    });
    await svc.raiseException(orch.orchestrationId, 'PROVIDER_FUNDING_REVERSED', 12_000n);
    if (!svc.suspensions.isSuspended('SETTLEMENT_ROUTE', orch.orchestrationId)) {
      throw new Error('expected route suspension');
    }
  });

  await scenario('G', 'Partial cross-rail settlement', async () => {
    const orch = await svc.beginOrchestration({
      idempotencyKey: 'scn-g',
      capsuleCommitmentId: commitCanonical({ domain: 'capsule', scn: 'G' }),
      legTemplates: [
        {
          legId: 'leg1',
          kind: 'FIAT_ACCOUNTING',
          irreversible: false,
          prerequisiteLegIds: [],
          amountMinor: 30_000n,
          currency: asCurrencyCode('USD'),
        },
        {
          legId: 'leg2',
          kind: 'FX_CONVERSION',
          irreversible: false,
          prerequisiteLegIds: ['leg1'],
          amountMinor: 15_000n,
          currency: asCurrencyCode('USD'),
        },
      ],
    });
    await svc.attachFundingEvidence(orch.orchestrationId, baseEvidence({
      fundingTransactionId: 'ftx-g',
      railId: 'prism-sim-us-domestic-ach',
      confirmedAmountMinor: 15_000n,
      observedFinalityClassification: 'OPERATIONAL_AVAILABILITY',
    }));
    if (orch.status === 'COMPLETED') {
      throw new Error('partial settlement must not mark completed');
    }
  });

  await scenario('H', 'Unknown external payment outcome', async () => {
    const evidence = buildFundingFinalityEvidence(baseEvidence({
      fundingTransactionId: 'ftx-h',
      railId: 'prism-sim-eu-international',
      observedFinalityClassification: 'UNKNOWN',
      providerTransactionRef: null,
    }));
    const spend = evaluateFundingEligibility('FIAT_SPENDING', evidence);
    if (spend.permitted) {
      throw new Error('unknown outcome cannot authorize spending');
    }
  });

  await scenario('I', 'Institution-approved prefunded settlement with limited exposure', () => {
    const policy = deriveFundingReleasePolicy({
      observedFinality: 'OPERATIONAL_AVAILABILITY',
      reconciliationStatus: 'PENDING',
      institutionPrefundApproved: true,
      providerGuaranteeEvidenceRef: null,
      collateralCoverageMinor: 0n,
      exposureMinor: 8_000n,
    });
    if (policy !== 'INSTITUTION_APPROVED_PREFUNDED') {
      throw new Error(`unexpected policy ${policy}`);
    }
  });

  await scenario('J', 'Irreversible native withdrawal against unverified incoming funds', async () => {
    const orch = await svc.beginOrchestration({
      idempotencyKey: 'scn-j',
      capsuleCommitmentId: commitCanonical({ domain: 'capsule', scn: 'J' }),
      legTemplates: [
        {
          legId: 'withdraw',
          kind: 'EXTERNAL_PAYOUT',
          irreversible: true,
          prerequisiteLegIds: ['fund'],
          amountMinor: 99_000n,
          currency: asCurrencyCode('USD'),
        },
        {
          legId: 'fund',
          kind: 'EXTERNAL_FUNDING',
          irreversible: false,
          prerequisiteLegIds: [],
          amountMinor: 99_000n,
          currency: asCurrencyCode('USD'),
        },
      ],
    });
    await svc.attachFundingEvidence(orch.orchestrationId, baseEvidence({
      fundingTransactionId: 'ftx-j',
      railId: 'prism-sim-card-funding',
      observedFinalityClassification: 'TECHNICAL_TRANSACTION_ACCEPTANCE',
      reversalExposureClassification: 'CHARGEBACK_WINDOW',
    }));
    const leg = await svc.attemptIrreversibleLeg(orch.orchestrationId, 'withdraw');
    if (leg.permitted) {
      throw new Error('unverified reversible funding must block withdrawal');
    }
  });

  const allPassed = scenarios.every((row) => row.passed);
  return Object.freeze({ allPassed, scenarios: Object.freeze(scenarios) });
}