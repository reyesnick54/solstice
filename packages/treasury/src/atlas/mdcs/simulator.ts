import type { Clock } from '../../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../../evidence/src/vault.ts';
import { addMs } from '../../../../config/src/clock.ts';
import { asJurisdiction } from '../../../../domain/src/jurisdiction.ts';
import { AuthorityIssuer } from '../../../../permissions/src/execution-authority.ts';
import { Money } from '../../../../money/src/money.ts';
import { asSpendabilityReservationId } from '../ids.ts';
import { buildSettlementInstruction } from './builder.ts';
import { AtlasMultiDomainConditionalSettlementEngine } from './coordinator.ts';
import {
  baselinePredicateContext,
  conditionalDeliveryPayment,
  crossCurrencyFxPayment,
  dualLegPartialFailure,
  institutionalSameCurrencyPayment,
  nativePurchaseWithFiat,
} from './fixtures.ts';
import { defaultSimulationLegPorts } from './leg-ports.ts';
import type { SettlementCoordinationSnapshot } from './types.ts';

export type MdcsScenarioId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

export type MdcsSimulationReport = {
  readonly scenarioId: MdcsScenarioId;
  readonly settlementId: string;
  readonly lifecycleState: string;
  readonly sealedEvidenceCount: number;
};

function authority(clock: Clock, intentRef: string, accountRef: string, amountMinor: bigint, currency: string) {
  const issuer = new AuthorityIssuer('mdcs-sim-secret');
  const now = clock.now();
  return issuer.issue({
    authorityId: `auth_${intentRef}`,
    intentId: intentRef,
    actionType: 'ATLAS_MDCS_SETTLEMENT',
    accountId: accountRef,
    idempotencyKey: `idem_auth_${intentRef}`,
    amount: Money.fromMinorUnits(amountMinor, currency),
    issuedAt: now,
    expiresAt: addMs(now, 900_000),
  });
}

export async function runMdcsScenario(
  scenarioId: MdcsScenarioId,
  clock: Clock,
  evidence: EvidenceVault,
): Promise<MdcsSimulationReport> {
  const engine = new AtlasMultiDomainConditionalSettlementEngine({
    clock,
    evidence,
    legPorts: defaultSimulationLegPorts(clock),
  });

  let built;
  let legModes: Record<string, 'SUCCESS' | 'UNAVAILABLE' | 'TIMEOUT_UNKNOWN' | 'ACCEPTED_ONLY'> = {};
  let postRegisterModes: ((snap: SettlementCoordinationSnapshot) => Record<string, typeof legModes[string]>) | null = null;

  switch (scenarioId) {
    case 'A':
      built = buildSettlementInstruction(institutionalSameCurrencyPayment('scen_a'));
      break;
    case 'B':
      built = buildSettlementInstruction(crossCurrencyFxPayment('scen_b'));
      break;
    case 'C':
      built = buildSettlementInstruction(conditionalDeliveryPayment('scen_c'));
      break;
    case 'D':
      built = buildSettlementInstruction(nativePurchaseWithFiat('scen_d'));
      break;
    case 'E':
      built = buildSettlementInstruction(dualLegPartialFailure('scen_e'));
      postRegisterModes = (snap) => {
        const leg2 = snap.instruction.legs.find((l) => l.kind === 'INSTITUTIONAL_BANK_TRANSFER');
        return leg2 ? { [leg2.legId]: 'UNAVAILABLE' } : {};
      };
      break;
    case 'F':
      built = buildSettlementInstruction(institutionalSameCurrencyPayment('scen_f'));
      postRegisterModes = (snap) => {
        const leg = snap.instruction.legs[0];
        return leg ? { [leg.legId]: 'TIMEOUT_UNKNOWN' } : {};
      };
      break;
    case 'G':
      built = buildSettlementInstruction(institutionalSameCurrencyPayment('scen_g'));
      break;
    default:
      throw new Error(`unknown scenario ${scenarioId}`);
  }

  const registered = engine.register(built);
  if (postRegisterModes) {
    legModes = postRegisterModes(registered);
  }
  engine.validate(registered.instruction.settlementId);
  const auth = authority(
    clock,
    built.originalActionIntentRef,
    built.sourceAccountRef,
    built.principalAmount.amountMinor,
    built.principalAmount.asset.currencyOrAssetCode,
  );
  engine.authorize(registered.instruction.settlementId, auth, ['ev_kernel_allow_1']);
  if (scenarioId !== 'G') {
    await engine.reserveFunds(registered.instruction.settlementId, {
      reservationId: asSpendabilityReservationId(`sres_${scenarioId}`),
      accountRef: built.sourceAccountRef,
      currency: 'USD',
      amountMinor: built.principalAmount.amountMinor,
      verifiedAvailableMinor: 50_000_000n,
      authority: auth,
      expiresAt: built.executionDeadline,
    });
    engine.evaluatePredicates(registered.instruction.settlementId, baselinePredicateContext());
    await engine.executeSettlementWorkflow(registered.instruction.settlementId, legModes);
  } else {
    await engine.reserveFunds(registered.instruction.settlementId, {
      reservationId: asSpendabilityReservationId('sres_G'),
      accountRef: built.sourceAccountRef,
      currency: 'USD',
      amountMinor: built.principalAmount.amountMinor,
      verifiedAvailableMinor: 50_000_000n,
      authority: auth,
      expiresAt: built.executionDeadline,
    });
    engine.evaluatePredicates(registered.instruction.settlementId, baselinePredicateContext());
    engine.reevaluateBeforeIrreversible(registered.instruction.settlementId, {
      priorDecision: {
        decisionId: 'sdec_g' as never,
        requestId: 'sreq_g' as never,
        institutionId: built.institutionId,
        accountRef: built.sourceAccountRef,
        currency: 'USD',
        requestedAmountMinor: built.principalAmount.amountMinor,
        verifiedEligibleAmountMinor: 0n,
        status: 'REJECTED',
        evidenceRefs: [],
        appliedRestrictions: [],
        policyVersion: built.policyVersion,
        riskDecisionRef: null,
        reservationRequirements: { required: true, reservationId: null, holdAmountMinor: null },
        decisionExpiresAt: built.executionDeadline,
        reasonCodes: [],
        reasons: [],
        decisionHash: 'hash_g',
        decidedAt: clock.now(),
      },
      request: {
        requestId: 'sreq_g' as never,
        institutionId: built.institutionId,
        accountRef: built.sourceAccountRef,
        currency: 'USD',
        requestedAmountMinor: built.principalAmount.amountMinor,
        economicActionType: 'INSTITUTIONAL_PAYMENT',
        authorizedPrincipalId: built.authorizedPrincipalId,
        agentId: null,
        mandateRef: null,
        counterpartyRef: built.counterpartyRefs[0] ?? 'cp:vendor-a',
        jurisdiction: asJurisdiction('US'),
        policyRef: 'policy:sim',
        requestExpiresAt: built.executionDeadline,
      },
      view: {
        institutionId: built.institutionId,
        accountRef: built.sourceAccountRef,
        currency: 'USD',
        ledgerBalanceMinor: 10_000_000n,
        verifiedAvailableMinor: 10_000_000n,
        restrictedMinor: 0n,
        availableAlreadyIncludesHolds: false,
        unsettledInboundMinor: 0n,
        allowUnsettledAsAvailable: false,
        accountStatus: 'ACTIVE',
        ownershipPrincipalId: built.authorizedPrincipalId,
        reconciliationStatus: 'MATCHED',
        evidenceObservedAt: clock.now(),
        evidenceRef: 'ev_stale',
        sourceSequenceHash: 'seq_g',
        institutionAvailable: true,
      },
      agentLimits: null,
      accountType: 'INSTITUTIONAL_DDA',
      counterpartyRef: built.counterpartyRefs[0] ?? 'cp:vendor-a',
      quoteExpiresAt: null,
      policyVersion: built.policyVersion,
      reservationStillValid: false,
    });
  }

  const finalSnap = engine.store.get(registered.instruction.settlementId)!;
  return Object.freeze({
    scenarioId,
    settlementId: finalSnap.instruction.settlementId,
    lifecycleState: finalSnap.instruction.lifecycleState,
    sealedEvidenceCount: evidence.list().filter((e) => e.kind === 'ATLAS_MDCS_SETTLEMENT').length,
  });
}

export async function runMdcsSimulationSuite(
  clock: Clock,
  evidence: EvidenceVault,
): Promise<readonly MdcsSimulationReport[]> {
  const ids: MdcsScenarioId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const reports: MdcsSimulationReport[] = [];
  for (const id of ids) {
    reports.push(await runMdcsScenario(id, clock, evidence));
  }
  return Object.freeze(reports);
}