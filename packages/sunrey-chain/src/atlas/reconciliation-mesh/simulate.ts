import type { UtcInstant } from '../../../../domain/src/time.ts';

import { InMemoryCheckpointStore } from './checkpoint.ts';
import { executeAuthorizedCompensatingCorrection, type UniversalLedgerCorrectionPort } from './correction.ts';
import { InMemoryDiscrepancyRegistry } from './discrepancy-registry.ts';
import { simulationInstitutionReconciliationProfile } from './profile.ts';
import { InMemoryTargetedSuspensionStore, type InstitutionalRiskEnginePort } from './risk-controls.ts';
import { AtlasReconciliationMeshService } from './mesh-service.ts';
import type { FinancialReconciliationRecord } from './types.ts';

const INSTITUTION = 'inst:sim-bank-north';

function record(partial: Partial<FinancialReconciliationRecord> & Pick<FinancialReconciliationRecord, 'recordId' | 'sourceSystem' | 'amountMinor' | 'currency' | 'observedAt'>): FinancialReconciliationRecord {
  return Object.freeze({
    institutionId: INSTITUTION,
    accountRef: 'acct-inst:sim-bank-north-primary',
    transactionId: null,
    providerReference: null,
    settlementInstructionRef: null,
    correlationId: null,
    counterpartyEvidenceRef: null,
  nativeAtomicQuantity: null,
    finalityState: null,
    duplicateOfRecordId: null,
    ...partial,
  });
}

const defaultRiskPort: InstitutionalRiskEnginePort = {
  proposeRestriction: () => Object.freeze({ accepted: true, restrictionRef: 'risk:restriction:sim' }),
};

export type SimulationScenarioResult = {
  readonly scenario: string;
  readonly classification: string;
  readonly passed: boolean;
};

export function runAtlasReconciliationMeshSimulations(now: UtcInstant): readonly SimulationScenarioResult[] {
  const results: SimulationScenarioResult[] = [];

  const runScenario = (
    name: string,
    internal: readonly FinancialReconciliationRecord[],
    external: readonly FinancialReconciliationRecord[],
    expect: string,
  ) => {
    const service = new AtlasReconciliationMeshService({
      checkpoints: new InMemoryCheckpointStore(),
      discrepancies: new InMemoryDiscrepancyRegistry(),
      suspensions: new InMemoryTargetedSuspensionStore(),
      risk: defaultRiskPort,
    });
    const profile = simulationInstitutionReconciliationProfile(INSTITUTION);
    const { report } = service.run({
      institutionId: INSTITUTION,
      profile,
      mode: 'FULL',
      now,
      correlationId: `sim:${name}`,
      internalRecords: internal,
      externalRecords: external,
    });
    const hit = report.matches.some((m) => m.classification === expect);
    results.push(Object.freeze({ scenario: name, classification: expect, passed: hit }));
  };

  runScenario(
    'matched_payment',
    [
      record({
        recordId: 'int-1',
        sourceSystem: 'UNIVERSAL_LEDGER',
        transactionId: 'txn-100',
        providerReference: 'prov-100',
        amountMinor: 50_000n,
        currency: 'USD',
        observedAt: now,
      }),
    ],
    [
      record({
        recordId: 'ext-1',
        sourceSystem: 'BANK_STATEMENT',
        transactionId: 'txn-100',
        providerReference: 'prov-100',
        amountMinor: 50_000n,
        currency: 'USD',
        observedAt: now,
      }),
    ],
    'MATCHED',
  );

  runScenario(
    'delayed_bank_statement',
    [
      record({
        recordId: 'int-delay',
        sourceSystem: 'PAYMENT_INSTRUCTION',
        correlationId: 'corr-delay',
        amountMinor: 10_000n,
        currency: 'USD',
        observedAt: now,
      }),
    ],
    [],
    'PENDING_EXPECTED_SETTLEMENT',
  );

  runScenario(
    'missing_internal_posting',
    [],
    [
      record({
        recordId: 'ext-missing-int',
        sourceSystem: 'PAYMENT_PROVIDER',
        providerReference: 'prov-ghost',
        amountMinor: 25_000n,
        currency: 'USD',
        observedAt: now,
      }),
    ],
    'MISSING_INTERNAL_RECORD',
  );

  runScenario(
    'duplicate_provider_notification',
    [],
    [
      record({
        recordId: 'ext-dup',
        sourceSystem: 'PAYMENT_PROVIDER',
        providerReference: 'prov-dup',
        amountMinor: 5_000n,
        currency: 'USD',
        observedAt: now,
        duplicateOfRecordId: 'ext-dup-original',
      }),
    ],
    'DUPLICATE_RECORD',
  );

  runScenario(
    'incorrect_settlement_amount',
    [
      record({
        recordId: 'int-wrong-amt',
        sourceSystem: 'SETTLEMENT_INSTRUCTION',
        settlementInstructionRef: 'settle-9',
        amountMinor: 100_000n,
        currency: 'USD',
        observedAt: now,
      }),
    ],
    [
      record({
        recordId: 'ext-wrong-amt',
        sourceSystem: 'EXCHANGE_SETTLEMENT',
        settlementInstructionRef: 'settle-9',
        amountMinor: 90_000n,
        currency: 'USD',
        observedAt: now,
      }),
    ],
    'AMOUNT_MISMATCH',
  );

  runScenario(
    'failed_native_blockchain_transfer',
    [
      record({
        recordId: 'chain-fail-int',
        sourceSystem: 'WALLET_ACTIVITY',
        transactionId: 'chain-tx-1',
        nativeAtomicQuantity: 1_000_000_000n,
        amountMinor: 0n,
        currency: 'SUNREY',
        observedAt: now,
        finalityState: 'PROVISIONAL',
      }),
    ],
    [
      record({
        recordId: 'chain-fail-ext',
        sourceSystem: 'NATIVE_BLOCKCHAIN',
        transactionId: 'chain-tx-1',
        nativeAtomicQuantity: 1_000_000_000n,
        amountMinor: 0n,
        currency: 'SUNREY',
        observedAt: now,
        finalityState: 'UNKNOWN',
      }),
    ],
    'FINALITY_MISMATCH',
  );

  runScenario(
    'unexpected_institutional_debit',
    [],
    [
      record({
        recordId: 'ext-unexpected',
        sourceSystem: 'BANK_STATEMENT',
        amountMinor: 2_000_000n,
        currency: 'USD',
        observedAt: now,
        providerReference: 'stmt-unknown-debit',
      }),
    ],
    'MISSING_INTERNAL_RECORD',
  );

  const materialService = new AtlasReconciliationMeshService({
    checkpoints: new InMemoryCheckpointStore(),
    discrepancies: new InMemoryDiscrepancyRegistry(),
    suspensions: new InMemoryTargetedSuspensionStore(),
    risk: defaultRiskPort,
  });
  const baseProfile = simulationInstitutionReconciliationProfile(INSTITUTION);
  const materialProfile = Object.freeze({ ...baseProfile, materialityThresholdMinor: 100n });
  materialService.run({
    institutionId: INSTITUTION,
    profile: materialProfile,
    mode: 'FULL',
    now,
    correlationId: 'sim:material',
    internalRecords: [
      record({
        recordId: 'int-material',
        sourceSystem: 'UNIVERSAL_LEDGER',
        transactionId: 'mat-1',
        amountMinor: 5_000_000n,
        currency: 'USD',
        observedAt: now,
      }),
    ],
    externalRecords: [
      record({
        recordId: 'ext-material',
        sourceSystem: 'BANK_STATEMENT',
        transactionId: 'mat-1',
        amountMinor: 1_000n,
        currency: 'USD',
        observedAt: now,
      }),
    ],
  });
  const suspended = materialService.ports.suspensions.listByInstitution(INSTITUTION).length > 0;
  results.push(Object.freeze({ scenario: 'material_targeted_suspension', classification: 'MATERIAL', passed: suspended }));

  return Object.freeze(results);
}

export async function runCompensatingCorrectionSimulation(now: UtcInstant): Promise<boolean> {
  const correctionPort: UniversalLedgerCorrectionPort = {
    postCompensatingJournal: async (req) =>
      Object.freeze({
        correctionId: req.correctionId,
        journalRef: `journal:comp:${req.correctionId}`,
        postedAt: now,
        doubleEntryPreserved: true,
      }),
  };
  const res = await executeAuthorizedCompensatingCorrection(correctionPort, {
    correctionId: 'corr-1',
    discrepancyId: 'disc:test',
    institutionId: INSTITUTION,
    currency: 'USD',
    amountMinor: 10_000n,
    narrative: 'compensating_entry',
    executionAuthorityRef: 'ea:sim-authorized',
  });
  return res.doubleEntryPreserved && res.journalRef.startsWith('journal:comp:');
}