import type { UtcInstant } from '@solstice/domain';
import { asStrategyCapsuleId, asStrategyCapsuleVersion, asStrategyFamilyId } from './ids.ts';
import { computeStrategyCapsuleMaterialHash } from './fingerprint.ts';
import type {
  StrategyCapsuleMaterial,
  StrategyCapsuleRecord,
  StrategyCapsuleScope,
} from './types.ts';

export const HELIOS_H1_OPTION_INCOME_RULE_ID = 'HELIOS_H1_OPTION_INCOME_V1';
export const HELIOS_H1_OPTION_INCOME_FAMILY_ID = asStrategyFamilyId('sfam_helios_h1_option_income');
export const HELIOS_H1_OPTION_INCOME_CAPSULE_ID = asStrategyCapsuleId('scap_helios_h1_option_income_v1');

const MIN_DTE = 30;
const MAX_DTE = 45;
const MIN_CALL_DELTA_MILLI = 200;
const MAX_CALL_DELTA_MILLI = 300;

export function buildHeliosH1OptionIncomeMaterial(): StrategyCapsuleMaterial {
  return Object.freeze({
    description: Object.freeze({
      strategyName: 'HELIOS H1 Option Income',
      hypothesis:
        'Short-dated covered calls on MULTI_ASSET_TREND ETF holdings and cash-secured puts on broad ETFs using CASH_SWEEP reserves improve carry without naked option risk.',
      economicRationale:
        'Fully collateralized option premium collection on liquid ETF sleeves with explicit mandate gating and conservative delta selection.',
      intendedEdge: 'Disciplined theta collection on already-held shares and reserved cash.',
      expectedOperatingRegime: 'US regular session with Alpaca paper connectivity and approved options mandate version.',
      knownFailureModes: Object.freeze([
        'Assignment on in-the-money short calls or puts',
        'Insufficient reserved cash or shares',
        'Options mandate not approved',
        'Underlying trend sleeve reduces share coverage',
      ]),
    }),
    instrumentUniverse: Object.freeze({
      supportedInstrumentClasses: Object.freeze(['ETF', 'OPTION']),
      instrumentIds: Object.freeze(['SPY', 'QQQ', 'IWM', 'VTI', 'VOO']),
      universeSelectionRules: Object.freeze([
        'HELIOS_H1_TREND_HOLDING_FOR_COVERED_CALL',
        'HELIOS_H1_BROAD_ETF_CASH_SWEEP_FOR_CSP',
      ]),
      venues: Object.freeze(['ALPACA_PAPER']),
      currencies: Object.freeze(['USD']),
      liquidityRequirements: Object.freeze(['LISTED_OPTION_CHAIN']),
      eligibilityRestrictions: Object.freeze([
        'MANDATE_OPTIONS_APPROVED',
        'COVERED_ONLY',
        'NO_NAKED_OPTIONS',
      ]),
    }),
    featureSpecification: Object.freeze({
      featureIds: Object.freeze(['option_delta_milli', 'days_to_expiry', 'trend_holding_shares', 'cash_sweep_reserved_minor']),
      dataDependencies: Object.freeze(['helios.investment-engine.alpaca.options_chain']),
      observationTypes: Object.freeze(['OPTION_QUOTE', 'EQUITY_POSITION', 'CASH_RESERVE']),
      lookbackWindows: Object.freeze(['0']),
      normalizationRules: Object.freeze(['integer_minor_units', 'delta_milli']),
      transformationVersions: Object.freeze(['helios-h1-option-income-v1']),
      sourceProviderRequirements: Object.freeze(['HELIOS_H1_ALPACA_PAPER']),
      freshnessRequirements: Object.freeze(['SESSION_OPEN']),
    }),
    modelDependencies: Object.freeze({
      grok: Object.freeze([]),
      s3m: Object.freeze([]),
      quantitative: Object.freeze([]),
      deterministicRuleId: HELIOS_H1_OPTION_INCOME_RULE_ID,
      deterministicRuleVersion: 'v1',
      featureEngineVersion: 'helios-h1-option-income-v1',
    }),
    decisionRule: Object.freeze({
      ruleType: 'COVERED_OPTION_INCOME',
      entryRule: Object.freeze({
        when: 'dte_between_30_45_and_delta_in_band_and_collateral_available',
        action: 'SELL_TO_OPEN',
        minDaysToExpiry: MIN_DTE,
        maxDaysToExpiry: MAX_DTE,
        minShortCallDeltaMilli: MIN_CALL_DELTA_MILLI,
        maxShortCallDeltaMilli: MAX_CALL_DELTA_MILLI,
        contractsPerOrder: '1',
      }),
      noActionRule: Object.freeze({
        when: 'mandate_blocks_options OR no_eligible_contract',
        action: 'NO_ACTION',
      }),
      exitRule: Object.freeze({
        when: 'buy_to_close OR assignment OR expiry',
        action: 'BUY_TO_CLOSE',
        requiresOpenShort: true,
      }),
      invalidationRule: Object.freeze({
        when: 'mandate_version_revoked OR collateral_insufficient',
        action: 'NO_ACTION',
      }),
      positionSizingRule: Object.freeze({
        contractsPerLot: '1',
        maximumConcurrentShortLegs: 10,
      }),
      maximumExposureAssumptions: Object.freeze({
        coveredCallsOnly: true,
        cashSecuredPutsOnly: true,
        sandboxAllocationBound: true,
      }),
      minimumEvidenceRequirements: Object.freeze({
        mandateOptionsApproved: true,
        alpacaPaperSnapshot: true,
      }),
    }),
    operatingAssumptions: Object.freeze({
      marketHours: Object.freeze(['US_EQUITY_SESSION']),
      minimumLiquidity: 'ALPACA_PAPER_LISTED',
      quoteRequirements: Object.freeze(['OPTION_BID_ASK_DELTA']),
      spreadLimitsBps: 100,
      dataDelayAssumptionMs: 0,
      maximumObservationAgeMs: 300_000,
      orderTypeAssumptions: Object.freeze(['LIMIT_OPTION_SINGLE_LEG']),
      executionModelAssumptions: Object.freeze(['helios-h1-alpaca-simulator-v1']),
      accountSizeLimits: Object.freeze({ minimumCashMinorForCsp: '4500000' }),
      capacityAssumptions: Object.freeze(['MANDATE_COLLATERAL_LOCK']),
    }),
    costModel: Object.freeze({
      commissionMinorPerContract: '0',
      spreadBps: 25,
      slippageBps: 15,
      exchangeFeesBps: 0,
      fundingBorrowCostBps: 0,
      marketDataCostAllocation: 'included_in_research_budget',
      inferenceResearchCostAllocation: 'zero_llm_inference',
      zeroCostForbidden: true,
    }),
    validity: Object.freeze({
      validFrom: null,
      expiresAt: null,
      regimeConstraints: Object.freeze(['PAPER', 'SIMULATION']),
      invalidatingConditions: Object.freeze(['MANDATE_OPTIONS_REVOKED', 'RECONCILIATION_BREAK']),
      modelVersionCompatibility: Object.freeze(['helios-h1-alpaca-simulator-v1']),
      dataVersionCompatibility: Object.freeze(['helios-h1-option-income-v1']),
    }),
    marketRegimePreferences: Object.freeze({
      permittedRegimes: Object.freeze(['LOW_VOL', 'TRENDING_UP']),
      prohibitedRegimes: Object.freeze(['LIQUIDITY_STRESS']),
      preferredRegimes: Object.freeze(['LOW_VOL']),
    }),
    fixedQualifiedParameters: Object.freeze({
      minDaysToExpiry: MIN_DTE,
      maxDaysToExpiry: MAX_DTE,
      minShortCallDeltaMilli: MIN_CALL_DELTA_MILLI,
      maxShortCallDeltaMilli: MAX_CALL_DELTA_MILLI,
      maximumConcurrentShortLegs: 10,
    }),
  });
}

export function buildHeliosH1OptionIncomeStrategyCapsule(input: {
  readonly createdAt: UtcInstant;
  readonly createdBy: string;
  readonly scope?: StrategyCapsuleScope;
  readonly customerId?: string | null;
  readonly qualificationState?: StrategyCapsuleRecord['qualificationState'];
  readonly workOrderId?: string | null;
}): StrategyCapsuleRecord {
  const scope = input.scope ?? 'GLOBAL';
  const material = buildHeliosH1OptionIncomeMaterial();
  return Object.freeze({
    strategyCapsuleId: HELIOS_H1_OPTION_INCOME_CAPSULE_ID,
    strategyFamilyId: HELIOS_H1_OPTION_INCOME_FAMILY_ID,
    version: asStrategyCapsuleVersion('1'),
    parentVersion: null,
    scope,
    customerId: scope === 'CUSTOMER_SCOPED' ? (input.customerId ?? null) : null,
    environment: 'PAPER',
    createdAt: input.createdAt,
    createdBy: input.createdBy,
    lineage: Object.freeze({
      workOrderId: input.workOrderId ?? null,
      researchLineageRefs: Object.freeze(['helios-h1-option-income']),
      parentProposalIds: Object.freeze([]),
    }),
    material,
    evidence: Object.freeze({
      researchResultRefs: Object.freeze([]),
      observationRefs: Object.freeze([]),
      provenanceRefs: Object.freeze([]),
      sourceIndependenceNotes: Object.freeze(['deterministic_rule_no_llm']),
      knownContradictions: Object.freeze([]),
      rejectedEvidenceRefs: Object.freeze([]),
      evidenceVaultRefs: Object.freeze([]),
    }),
    qualificationState: input.qualificationState ?? 'EVALUATION_PENDING',
    qualificationAt: null,
    materialHash: computeStrategyCapsuleMaterialHash(material, scope),
    frozen: true,
    evaluationRefs: Object.freeze([]),
    simulationOnly: true,
    llmDeployable: false,
  });
}