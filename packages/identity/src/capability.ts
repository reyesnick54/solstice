import type { UtcInstant } from '../../domain/src/time.ts';
import { isExpired } from '../../config/src/clock.ts';
import type { AuthenticationAssurance } from './assurance.ts';
import { assuranceAtLeast } from './assurance.ts';
import type { CapabilityGrantId, SolsticeIdentityId } from './ids.ts';
import { kycIsFresh, type KycRecord } from './kyc.ts';
import { isUsableIdentityStatus, type IdentityStatus } from './model.ts';
import type { IdentitySession } from './auth.ts';

/**
 * Authoritative capabilities. These are not ActionTypes.
 * Mapping onto Kernel action types is explicit and one-way.
 */
export const IDENTITY_CAPABILITIES = [
  'ACCOUNT_OPEN_REQUEST',
  'TRANSFER_REQUEST',
  'VIEW_ACCOUNT',
  'MANAGE_PROFILE',
  'MANAGE_BENEFICIARY',
  'POST_DEPOSIT_REQUEST',
  'POST_WITHDRAWAL_REQUEST',
  'PAYMENT_REQUEST',
  'FX_QUOTE_REQUEST',
  'HOLD_REQUEST',
  'FEE_ASSESS_REQUEST',
  'REVERSAL_REQUEST',
  'INTEREST_POST_REQUEST',
  'SETTLEMENT_REQUEST',
  'CARD_MANAGE_REQUEST',
  'CARD_AUTHORIZE_REQUEST',
  'CARD_CLEAR_REQUEST',
  'VIEW_ECONOMIC_GRAPH',
  'DECLARE_ECONOMIC_FACT',
  'OPERATE_ECONOMIC_GRAPH',
  'CONFIRM_ECONOMIC_MANDATE',
  'VIEW_GROWTH_PLAN',
  'VIEW_ECONOMIC_VALUE',
  'OPERATE_GROWTH_ORCHESTRATOR',
  'WALLET_PROVISION_REQUEST',
  'ACCEPTANCE_MANAGE_REQUEST',
  'TREASURY_OPERATE_REQUEST',
  'INVESTMENT_OPERATE_REQUEST',
  'VIEW_REGULATORY_TWIN',
  'OPERATE_REGULATORY_TWIN',
  'RUN_HISTORICAL_CUSTOMER_SCENARIO',
  'VAULT_VIEW_OWN',
  'VAULT_EXPORT_OWN',
  'VAULT_DELETE_OWN',
  'VAULT_INGEST_OWN',
  'OPERATE_PERSONAL_DATA_VAULT',
  'CONSENT_GRANT_OWN',
  'CONSENT_REVOKE_OWN',
  'CONSENT_VIEW_OWN',
  'CLEAN_ROOM_REQUEST',
  'CLEAN_ROOM_OPERATE',
  'SUNREY_COIN_VIEW',
  'SUNREY_COIN_OPERATE_REQUEST',
  'INFORMATION_MARKET_VIEW',
  'INFORMATION_MARKET_OPERATE',
  'EXCHANGE_VIEW',
  'EXCHANGE_OPERATE_REQUEST',
  'CUSTODY_OPERATE_REQUEST',
  'ADD_WITHDRAWAL_DESTINATION',
  'AGENT_USE',
  'AGENT_ACTION_APPROVE',
  'PAYMENT_APPROVE',
  'INVESTMENT_PROPOSE',
  'AUTHORITY_PATH_REHEARSE',
  'ADMIN_COMPLIANCE',
  'ADMIN_COMPLIANCE_APPROVE',
  'ADMIN_SUPPORT',
  'ADMIN_SUPPORT_SENSITIVE',
  'ADMIN_TREASURY',
  'ADMIN_PAYMENTS',
  'ADMIN_RECONCILIATION',
  'ADMIN_EXCHANGE_SURVEILLANCE',
  'ADMIN_CUSTODY',
  'ADMIN_SECURITY',
  'ADMIN_FRAUD',
  'ADMIN_SRE',
  'ADMIN_AUDIT',
  'ADMIN_PLATFORM',
  'ADMIN_AGENT',
  'ADMIN_HELIOS',
] as const;

export type IdentityCapability = (typeof IDENTITY_CAPABILITIES)[number];

export const ACTION_TYPE_FOR_CAPABILITY: Readonly<Record<IdentityCapability, readonly string[]>> = {
  ACCOUNT_OPEN_REQUEST: ['OPEN_ACCOUNT'],
  TRANSFER_REQUEST: ['INTERNAL_TRANSFER'],
  VIEW_ACCOUNT: [],
  MANAGE_PROFILE: [],
  MANAGE_BENEFICIARY: ['CREATE_BENEFICIARY'],
  POST_DEPOSIT_REQUEST: ['POST_DEPOSIT'],
  POST_WITHDRAWAL_REQUEST: ['POST_WITHDRAWAL'],
  PAYMENT_REQUEST: ['INITIATE_PAYMENT', 'CANCEL_PAYMENT', 'ACCEPT_INBOUND_PAYMENT'],
  FX_QUOTE_REQUEST: ['CREATE_FX_QUOTE', 'ACCEPT_FX_QUOTE', 'EXECUTE_FX_QUOTE'],
  HOLD_REQUEST: ['CREATE_HOLD', 'ADJUST_HOLD', 'RELEASE_HOLD', 'CAPTURE_HOLD', 'CANCEL_HOLD'],
  FEE_ASSESS_REQUEST: ['POST_FEE'],
  REVERSAL_REQUEST: ['POST_REVERSAL'],
  INTEREST_POST_REQUEST: ['POST_INTEREST'],
  SETTLEMENT_REQUEST: ['INITIATE_PENDING_SETTLEMENT', 'SETTLE_PENDING', 'RETURN_PENDING'],
  CARD_MANAGE_REQUEST: [
    'REQUEST_CARD',
    'ACTIVATE_CARD',
    'FREEZE_CARD',
    'UNFREEZE_CARD',
    'CLOSE_CARD',
    'UPDATE_CARD_CONTROLS',
    'OPEN_CARD_DISPUTE',
    'DECIDE_CARD_DISPUTE',
    'PROVISION_CARD_TO_WALLET',
    'SUSPEND_WALLET_TOKEN',
  ],
  CARD_AUTHORIZE_REQUEST: ['AUTHORIZE_CARD_PURCHASE', 'REVERSE_CARD_AUTHORIZATION'],
  CARD_CLEAR_REQUEST: ['CLEAR_CARD_TRANSACTION', 'REFUND_CARD_TRANSACTION', 'ASSESS_CARD_FEE'],
  VIEW_ECONOMIC_GRAPH: [],
  DECLARE_ECONOMIC_FACT: [],
  OPERATE_ECONOMIC_GRAPH: [],
  CONFIRM_ECONOMIC_MANDATE: [],
  VIEW_GROWTH_PLAN: [],
  VIEW_ECONOMIC_VALUE: [],
  OPERATE_GROWTH_ORCHESTRATOR: [],
  WALLET_PROVISION_REQUEST: ['PROVISION_CARD_TO_WALLET', 'SUSPEND_WALLET_TOKEN'],
  ACCEPTANCE_MANAGE_REQUEST: [
    'REGISTER_ACCEPTANCE_DEVICE',
    'CREATE_ACCEPTANCE_SESSION',
    'START_ACCEPTANCE_PAYMENT',
    'SETTLE_ACCEPTANCE_PAYMENT',
  ],
  TREASURY_OPERATE_REQUEST: [
    'RESERVE_TREASURY_LIQUIDITY',
    'RELEASE_TREASURY_LIQUIDITY',
    'COMMIT_TREASURY_LIQUIDITY',
    'PROPOSE_TREASURY_REBALANCE',
    'EXECUTE_TREASURY_REBALANCE',
    'SET_TREASURY_KILL_SWITCH',
  ],
  INVESTMENT_OPERATE_REQUEST: [
    'OPEN_INVESTMENT_ACCOUNT',
    'FUND_BROKERAGE_CASH',
    'WITHDRAW_BROKERAGE_CASH',
    'CREATE_PAPER_ORDER',
    'CANCEL_PAPER_ORDER',
    'SETTLE_INVESTMENT',
    'PROCESS_CORPORATE_ACTION',
  ],
  VIEW_REGULATORY_TWIN: [],
  OPERATE_REGULATORY_TWIN: [],
  RUN_HISTORICAL_CUSTOMER_SCENARIO: [],
  VAULT_VIEW_OWN: [],
  VAULT_EXPORT_OWN: [],
  VAULT_DELETE_OWN: [],
  VAULT_INGEST_OWN: [],
  OPERATE_PERSONAL_DATA_VAULT: [],
  CONSENT_GRANT_OWN: [],
  CONSENT_REVOKE_OWN: [],
  CONSENT_VIEW_OWN: [],
  CLEAN_ROOM_REQUEST: [],
  CLEAN_ROOM_OPERATE: [],
  SUNREY_COIN_VIEW: [],
  SUNREY_COIN_OPERATE_REQUEST: ['ISSUE_SUNREY_COIN', 'TRANSFER_SUNREY_COIN', 'BURN_SUNREY_COIN'],
  INFORMATION_MARKET_VIEW: [],
  INFORMATION_MARKET_OPERATE: [],
  EXCHANGE_VIEW: [],
  EXCHANGE_OPERATE_REQUEST: [
    'OPEN_EXCHANGE_ACCOUNT',
    'PLACE_EXCHANGE_ORDER',
    'CANCEL_EXCHANGE_ORDER',
    'SETTLE_EXCHANGE_TRADE',
    'HALT_EXCHANGE',
    'DECIDE_ASSET_LISTING',
    'RESTRICT_EXCHANGE_PARTICIPANT',
    'SET_EXCHANGE_CONTROL',
    'CONFIRM_CAPACITY_RESERVATION',
    'ACTIVATE_CAPACITY_RESERVATION',
  ],
  CUSTODY_OPERATE_REQUEST: [
    'CREDIT_EXTERNAL_DEPOSIT',
    'INITIATE_ASSET_WITHDRAWAL',
  ],
  ADD_WITHDRAWAL_DESTINATION: ['ADD_WITHDRAWAL_DESTINATION'],
  AGENT_USE: [],
  AGENT_ACTION_APPROVE: [],
  PAYMENT_APPROVE: [],
  INVESTMENT_PROPOSE: [],
  AUTHORITY_PATH_REHEARSE: ['REHEARSE_AUTHORITY_PATH'],
  ADMIN_COMPLIANCE: [],
  ADMIN_COMPLIANCE_APPROVE: [],
  ADMIN_SUPPORT: [],
  ADMIN_SUPPORT_SENSITIVE: [],
  ADMIN_TREASURY: [],
  ADMIN_PAYMENTS: [],
  ADMIN_RECONCILIATION: [],
  ADMIN_EXCHANGE_SURVEILLANCE: [],
  ADMIN_CUSTODY: [],
  ADMIN_SECURITY: [],
  ADMIN_FRAUD: [],
  ADMIN_SRE: [],
  ADMIN_AUDIT: [],
  ADMIN_PLATFORM: [],
  ADMIN_AGENT: [],
  ADMIN_HELIOS: [],
};

export const ACTION_TYPES_FOR_CAPABILITY = ACTION_TYPE_FOR_CAPABILITY;

export type CapabilityGrant = {
  readonly grantId: CapabilityGrantId;
  readonly identityId: SolsticeIdentityId;
  readonly capability: IdentityCapability;
  readonly source: 'IDENTITY_SERVICE' | 'ROLE' | 'RELATIONSHIP';
  readonly issuedAt: UtcInstant;
  readonly expiresAt: UtcInstant;
  readonly revokedAt: UtcInstant | null;
};

export function isGrantActive(grant: CapabilityGrant, now: UtcInstant): boolean {
  return grant.revokedAt === null && !isExpired(grant.expiresAt, now);
}

export function actionTypesFromCapabilities(
  capabilities: readonly IdentityCapability[],
): readonly string[] {
  const types = new Set<string>();
  for (const capability of capabilities) {
    for (const actionType of ACTION_TYPE_FOR_CAPABILITY[capability]) {
      types.add(actionType);
    }
  }
  return Object.freeze([...types]);
}

export type CapabilityDerivationFacts = {
  readonly identityStatus: IdentityStatus;
  readonly session: IdentitySession | null;
  readonly kyc: KycRecord | null;
  readonly grants: readonly CapabilityGrant[];
  readonly now: UtcInstant;
};

const FINANCIAL_CAPABILITIES: readonly IdentityCapability[] = [
  'ACCOUNT_OPEN_REQUEST',
  'TRANSFER_REQUEST',
  'POST_DEPOSIT_REQUEST',
  'POST_WITHDRAWAL_REQUEST',
  'PAYMENT_REQUEST',
  'FX_QUOTE_REQUEST',
  'HOLD_REQUEST',
  'FEE_ASSESS_REQUEST',
  'REVERSAL_REQUEST',
  'INTEREST_POST_REQUEST',
  'SETTLEMENT_REQUEST',
  'CARD_MANAGE_REQUEST',
  'CARD_AUTHORIZE_REQUEST',
  'CARD_CLEAR_REQUEST',
  'WALLET_PROVISION_REQUEST',
  'ACCEPTANCE_MANAGE_REQUEST',
  'TREASURY_OPERATE_REQUEST',
  'INVESTMENT_OPERATE_REQUEST',
  'SUNREY_COIN_OPERATE_REQUEST',
  'EXCHANGE_OPERATE_REQUEST',
  'CUSTODY_OPERATE_REQUEST',
];

/**
 * Capabilities derive from identity facts. An actor cannot add a grant
 * by asserting an ActionType. MANAGE_BENEFICIARY is never inferred.
 */
export function deriveCapabilities(facts: CapabilityDerivationFacts): readonly IdentityCapability[] {
  if (!isUsableIdentityStatus(facts.identityStatus)) {
    return Object.freeze([]);
  }
  if (!facts.session || facts.session.revocationState !== 'ACTIVE') {
    return Object.freeze([]);
  }
  if (isExpired(facts.session.expiresAt, facts.now)) {
    return Object.freeze([]);
  }
  if (facts.session.riskState === 'BLOCKED') {
    return Object.freeze([]);
  }

  const granted = new Set<IdentityCapability>();
  for (const grant of facts.grants) {
    if (!isGrantActive(grant, facts.now)) {
      continue;
    }
    if (grant.capability === 'MANAGE_BENEFICIARY' || grant.capability === 'ADD_WITHDRAWAL_DESTINATION') {
      granted.add(grant.capability);
      continue;
    }
    granted.add(grant.capability);
  }

  if (assuranceAtLeast(facts.session.authenticationStrength, 'STANDARD')) {
    granted.add('VIEW_ACCOUNT');
    granted.add('MANAGE_PROFILE');
    granted.add('VIEW_ECONOMIC_GRAPH');
    granted.add('DECLARE_ECONOMIC_FACT');
    granted.add('VIEW_GROWTH_PLAN');
    granted.add('VIEW_ECONOMIC_VALUE');
    granted.add('CONFIRM_ECONOMIC_MANDATE');
    granted.add('CONSENT_VIEW_OWN');
    granted.add('CONSENT_GRANT_OWN');
    granted.add('CONSENT_REVOKE_OWN');
    granted.add('SUNREY_COIN_VIEW');
    granted.add('INFORMATION_MARKET_VIEW');
    granted.add('EXCHANGE_VIEW');
  }

  const kycFresh = facts.kyc !== null && kycIsFresh(facts.kyc, facts.now);
  if (!kycFresh || !assuranceAtLeast(facts.session.authenticationStrength, 'STRONG')) {
    for (const financial of FINANCIAL_CAPABILITIES) {
      granted.delete(financial);
    }
  }

  return Object.freeze([...granted]);
}

export function requiredAssuranceFor(capability: IdentityCapability): AuthenticationAssurance {
  if (capability === 'ADD_WITHDRAWAL_DESTINATION') {
    return 'HIGH_ASSURANCE';
  }
  if (
    FINANCIAL_CAPABILITIES.includes(capability) ||
    capability === 'MANAGE_BENEFICIARY' ||
    capability === 'VAULT_EXPORT_OWN' ||
    capability === 'VAULT_DELETE_OWN' ||
    capability === 'OPERATE_PERSONAL_DATA_VAULT' ||
    capability === 'AGENT_ACTION_APPROVE' ||
    capability === 'PAYMENT_APPROVE' ||
    capability === 'ADMIN_COMPLIANCE' ||
    capability === 'ADMIN_COMPLIANCE_APPROVE' ||
    capability === 'ADMIN_SUPPORT_SENSITIVE' ||
    capability === 'ADMIN_TREASURY' ||
    capability === 'ADMIN_PAYMENTS' ||
    capability === 'ADMIN_RECONCILIATION' ||
    capability === 'ADMIN_EXCHANGE_SURVEILLANCE' ||
    capability === 'ADMIN_CUSTODY' ||
    capability === 'ADMIN_SECURITY' ||
    capability === 'ADMIN_FRAUD' ||
    capability === 'ADMIN_SRE' ||
    capability === 'ADMIN_PLATFORM' ||
    capability === 'ADMIN_AGENT' ||
    capability === 'ADMIN_HELIOS'
  ) {
    return 'STRONG';
  }
  if (capability === 'AUTHORITY_PATH_REHEARSE') {
    return 'HIGH_ASSURANCE';
  }
  return 'STANDARD';
}
