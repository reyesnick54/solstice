import { asJurisdiction } from '../../../domain/src/jurisdiction.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { hashLedgerSnapshot, hashProviderBalance, sealLedgerTwinRecord } from './ledger-twin.ts';
import { asSpendabilityRequestId } from './ids.ts';
import type { AgentSpendLimits, InstitutionalAccountFinancialView, SpendabilityRequest } from './types.ts';

export const ATLAS_SIM_INSTITUTION = 'inst:atlas_sim_bank';
export const ATLAS_SIM_ACCOUNT = 'acct:institutional_usd_operating';
export const ATLAS_SIM_EVIDENCE_REF = 'ev_atlas_sim_balance_v1';
export const ATLAS_SIM_NOW = asUtcInstant('2026-11-28T12:00:00.000Z');

const USD_100_000 = 10_000_000n;
const USD_70_000 = 7_000_000n;
const USD_30_000 = 3_000_000n;
const USD_50_000 = 5_000_000n;
const USD_25_000 = 2_500_000n;

export function atlasSimulationAccountView(): InstitutionalAccountFinancialView {
  return Object.freeze({
    institutionId: ATLAS_SIM_INSTITUTION,
    accountRef: ATLAS_SIM_ACCOUNT,
    currency: 'USD',
    ledgerBalanceMinor: USD_100_000,
    verifiedAvailableMinor: USD_70_000,
    restrictedMinor: USD_30_000,
    availableAlreadyIncludesHolds: true,
    unsettledInboundMinor: 500_000n,
    allowUnsettledAsAvailable: false,
    accountStatus: 'ACTIVE',
    ownershipPrincipalId: 'principal:institutional_treasurer',
    reconciliationStatus: 'MATCHED',
    evidenceObservedAt: ATLAS_SIM_NOW,
    evidenceRef: ATLAS_SIM_EVIDENCE_REF,
    sourceSequenceHash: 'seq_atlas_sim_1',
    institutionAvailable: true,
  });
}

export function atlasSimulationAgentLimits(): AgentSpendLimits {
  return Object.freeze({
    transactionLimitMinor: USD_50_000,
    dailyRemainingMinor: USD_25_000,
    mandateRevoked: false,
    policyRef: 'mandate:agent-treasury-v1',
  });
}

export function atlasSimulationRequest(requestedMinor: bigint): SpendabilityRequest {
  return Object.freeze({
    requestId: asSpendabilityRequestId('sreq_atlas_sim_agent_1'),
    institutionId: ATLAS_SIM_INSTITUTION,
    accountRef: ATLAS_SIM_ACCOUNT,
    currency: 'USD',
    requestedAmountMinor: requestedMinor,
    economicActionType: 'AGENT_INITIATED_PAYMENT',
    authorizedPrincipalId: 'principal:institutional_treasurer',
    agentId: 'agent:treasury_assistant',
    mandateRef: 'mandate:agent-treasury-v1',
    counterpartyRef: 'cp:vendor_acme',
    jurisdiction: asJurisdiction('US'),
    policyRef: 'policy:institutional-spend-v1',
    requestExpiresAt: asUtcInstant('2026-11-28T13:00:00.000Z'),
  });
}

export function atlasSimulationTwin(view: InstitutionalAccountFinancialView) {
  const ledgerSnapshotHash = hashLedgerSnapshot({
    accountRef: view.accountRef,
    currency: view.currency,
    ledgerBalanceMinor: view.ledgerBalanceMinor,
    journalTipSeq: '42',
  });
  const providerBalanceHash = hashProviderBalance({
    provider: 'SIMULATED_INSTITUTIONAL_PROVIDER',
    externalAccount: view.accountRef,
    currency: view.currency,
    reportedMinor: view.ledgerBalanceMinor,
    availableMinor: view.verifiedAvailableMinor,
    reportedAt: view.evidenceObservedAt,
    evidenceSource: 'institutional-provider-runtime-v1',
  });
  return sealLedgerTwinRecord(
    Object.freeze({
      ledgerSnapshotHash,
      providerBalanceHash,
      reconciliationConclusion: 'MATCHED',
      sequenceNumber: 1n,
      priorTwinHash: '0'.repeat(64),
      observedAt: view.evidenceObservedAt,
    }),
    view.evidenceRef,
  );
}

export const ATLAS_EXPECTED_MAX_AGENT_ELIGIBLE = USD_25_000;