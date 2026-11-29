import { ENVIRONMENT } from '@solstice/config';

export type ProductionActivationGateStatus = 'DISABLED' | 'SIMULATION_QUALIFIED' | 'BLOCKED';

export type ProductionActivationGateRow = {
  readonly capabilityId: string;
  readonly title: string;
  readonly technicalReadiness: ProductionActivationGateStatus;
  readonly securityQualification: ProductionActivationGateStatus;
  readonly operationalReadiness: ProductionActivationGateStatus;
  readonly activationStatus: 'DISABLED';
  readonly blockingConditions: readonly string[];
  readonly configurationBypassPossible: false;
};

export const SFF3_PRODUCTION_ACTIVATION_GATES: readonly ProductionActivationGateRow[] = Object.freeze([
  gate('live-banking-connectivity', 'Live banking connectivity'),
  gate('live-account-funding', 'Live account funding'),
  gate('card-funding', 'Card funding'),
  gate('international-payments', 'International payments'),
  gate('stablecoin-settlement', 'Stablecoin-enabled settlement'),
  gate('native-crypto-trading', 'Native cryptocurrency trading'),
  gate('native-asset-withdrawals', 'Native asset withdrawals'),
  gate('custody-operations', 'Custody operations'),
  gate('institutional-deposit-claims', 'Institutional deposit claims'),
  gate('merchant-settlement', 'Merchant settlement'),
  gate('helios-financial-execution', 'Helios financial execution'),
  gate('automated-commercial-payments', 'Automated commercial payments'),
  gate('productive-machine-commerce', 'Productive machine commerce'),
  gate('native-blockchain-mainnet', 'Native blockchain mainnet'),
]);

function gate(capabilityId: string, title: string): ProductionActivationGateRow {
  return Object.freeze({
    capabilityId,
    title,
    technicalReadiness: 'SIMULATION_QUALIFIED',
    securityQualification: 'BLOCKED',
    operationalReadiness: 'BLOCKED',
    activationStatus: 'DISABLED',
    blockingConditions: Object.freeze([
      'Independent security audit not completed',
      'Regulatory licenses or exemptions not recorded',
      'Counsel-confirmed corridor activation absent',
      'Multi-party governance ceremony not executed',
      `ENVIRONMENT remains ${ENVIRONMENT}; LIVE_* flags must stay false until gates authorize`,
    ]),
    configurationBypassPossible: false,
  });
}

export type ProductionActivationGateRegistry = {
  readonly schemaVersion: 'sff3-production-activation-gates-v1';
  readonly reference: 'SFF3-060';
  readonly environment: typeof ENVIRONMENT;
  readonly defaultUnapprovedDisabled: true;
  readonly gates: readonly ProductionActivationGateRow[];
  readonly auditableHistoryRequired: true;
};

export function buildProductionActivationGateRegistry(): ProductionActivationGateRegistry {
  return Object.freeze({
    schemaVersion: 'sff3-production-activation-gates-v1',
    reference: 'SFF3-060',
    environment: ENVIRONMENT,
    defaultUnapprovedDisabled: true,
    gates: SFF3_PRODUCTION_ACTIVATION_GATES,
    auditableHistoryRequired: true,
  });
}