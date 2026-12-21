import { asUtcInstant, type Jurisdiction, type Residency, type UtcInstant } from '@solstice/domain';
import { isLiveCapabilityActive, type LiveCapabilityEnv } from '@solstice/config';

export type CivicLegalReviewState = 'RESEARCH_REQUIRED';

export const CIVIC_POLICY_FACT_IDS = Object.freeze([
  'civic-verification-eligible',
  'civic-data-category-prohibited',
  'civic-subject-type-allowed',
  'skyrey-trading-eligible',
] as const);

export type CivicPolicyFactId = (typeof CIVIC_POLICY_FACT_IDS)[number];

export type CivicPolicyFactDefinition = Readonly<{
  readonly factId: CivicPolicyFactId;
  readonly description: string;
  readonly legalReviewState: CivicLegalReviewState;
}>;

/** Declarative policy facts (Wave 0). Counsel has not reviewed any row. */
export const CIVIC_POLICY_FACT_DEFINITIONS: readonly CivicPolicyFactDefinition[] = Object.freeze([
  Object.freeze({
    factId: 'civic-verification-eligible',
    description:
      'Member is aged 18 or over and resident in a jurisdiction enabled for civic verification; jurisdictions default disabled.',
    legalReviewState: 'RESEARCH_REQUIRED',
  }),
  Object.freeze({
    factId: 'civic-data-category-prohibited',
    description:
      'Political opinion, voting behaviour, party membership, and religious or philosophical belief are prohibited civic data categories.',
    legalReviewState: 'RESEARCH_REQUIRED',
  }),
  Object.freeze({
    factId: 'civic-subject-type-allowed',
    description: 'Civic subjects must be PUBLIC_AUTHORITY, INSTITUTION, or JURISDICTION only.',
    legalReviewState: 'RESEARCH_REQUIRED',
  }),
  Object.freeze({
    factId: 'skyrey-trading-eligible',
    description:
      'Testnet and simulation SkyRey trading allowed; real-money trading requires skyrey-exchange-live-trading and jurisdiction digital-asset rules.',
    legalReviewState: 'RESEARCH_REQUIRED',
  }),
]);

export const CIVIC_SUBJECT_TYPES = Object.freeze([
  'PUBLIC_AUTHORITY',
  'INSTITUTION',
  'JURISDICTION',
] as const);

export type CivicSubjectType = (typeof CIVIC_SUBJECT_TYPES)[number];

/** Prohibited civic data category codes — never store member political or belief content. */
export const CIVIC_PROHIBITED_DATA_CATEGORIES = Object.freeze([
  'POLITICAL_OPINION',
  'VOTING_BEHAVIOUR',
  'PARTY_MEMBERSHIP',
  'RELIGIOUS_OR_PHILOSOPHICAL_BELIEF',
] as const);

export type CivicProhibitedDataCategory = (typeof CIVIC_PROHIBITED_DATA_CATEGORIES)[number];

export const SKYREY_LIVE_CAPABILITY_IDS = Object.freeze({
  nativeMainnet: 'skyrey-native-asset-mainnet',
  exchangeLiveTrading: 'skyrey-exchange-live-trading',
  custodyLive: 'skyrey-custody-live',
  civicSourceConnectors: 'skyrey-civic-source-connectors',
  integrityApiPaidAccess: 'skyrey-integrity-api-paid-access',
  testimonyVault: 'skyrey-testimony-vault',
} as const);

export type SkyreyTradingProfile = 'simulation' | 'testnet' | 'live';

export const CIVIC_VERIFICATION_ACTION_TYPE = 'CIVIC_VERIFICATION_WORK' as const;
export const CIVIC_RIGHT_OF_REPLY_ACTION_TYPE = 'CIVIC_INSTITUTIONAL_RIGHT_OF_REPLY' as const;
export const SKYREY_EXCHANGE_ORDER_ACTION_TYPE = 'SKYREY_EXCHANGE_ORDER' as const;

export type ProposedCivicVerificationAction = Readonly<{
  readonly kind: 'civic_verification';
  readonly actorId: string;
  readonly memberAgeYears: number;
  readonly residency: Residency;
  readonly jurisdiction: Jurisdiction;
  readonly subjectType: string;
  readonly dataCategory: string;
  readonly subjectId: string;
  readonly claimRef: string;
  readonly requestedAt: UtcInstant;
  readonly idempotencyKey: string;
}>;

export type ProposedCivicRightOfReplyAction = Readonly<{
  readonly kind: 'civic_right_of_reply';
  readonly actorId: string;
  readonly memberAgeYears: number;
  readonly residency: Residency;
  readonly jurisdiction: Jurisdiction;
  readonly subjectType: string;
  readonly subjectId: string;
  readonly replyRef: string;
  readonly requestedAt: UtcInstant;
  readonly idempotencyKey: string;
}>;

export type SkyreyConsumerTradingOperation = 'QUOTE' | 'ORDER' | 'WITHDRAWAL';

export type ProposedSkyreyTradingAction = Readonly<{
  readonly kind: 'skyrey_trading';
  readonly actorId: string;
  readonly tradingProfile: SkyreyTradingProfile;
  readonly jurisdiction: Jurisdiction;
  readonly jurisdictionDigitalAssetsPermitted: boolean;
  readonly instrumentRef: string;
  readonly operation: SkyreyConsumerTradingOperation;
  readonly requestedAt: UtcInstant;
  readonly idempotencyKey: string;
  readonly liveEnv?: LiveCapabilityEnv;
}>;

export type ProposedCivicAction =
  | ProposedCivicVerificationAction
  | ProposedCivicRightOfReplyAction
  | ProposedSkyreyTradingAction;

/**
 * Jurisdictions enabled for civic verification. Wave 0: none (default deny).
 * Saudi Arabia remains explicitly disabled even if added later without review.
 */
const EXPLICITLY_DISABLED_CIVIC_JURISDICTIONS = Object.freeze(new Set<string>(['SA']));

const ENABLED_CIVIC_VERIFICATION_JURISDICTIONS = Object.freeze(new Set<string>([]));

export function jurisdictionCivicVerificationEnabled(jurisdiction: Jurisdiction): boolean {
  const code = String(jurisdiction);
  if (EXPLICITLY_DISABLED_CIVIC_JURISDICTIONS.has(code)) {
    return false;
  }
  return ENABLED_CIVIC_VERIFICATION_JURISDICTIONS.has(code);
}

export function isCivicSubjectTypeAllowed(subjectType: string): subjectType is CivicSubjectType {
  return (CIVIC_SUBJECT_TYPES as readonly string[]).includes(subjectType);
}

export function isProhibitedCivicDataCategory(category: string): category is CivicProhibitedDataCategory {
  return (CIVIC_PROHIBITED_DATA_CATEGORIES as readonly string[]).includes(category);
}

export type EvaluatedCivicPolicyFacts = Readonly<{
  readonly verificationEligible: boolean;
  readonly prohibitedDataCategoryRequested: boolean;
  readonly subjectTypeAllowed: boolean;
  readonly skyreyTradingEligible: boolean;
  readonly skyreyExchangeLiveActive: boolean;
  readonly reasonCodes: readonly string[];
}>;

export const CIVIC_POLICY_REASON_CODES = Object.freeze({
  UNDER_18: 'CIVIC_VERIFICATION_UNDER_18',
  JURISDICTION_DISABLED: 'CIVIC_VERIFICATION_JURISDICTION_DISABLED',
  PROHIBITED_DATA_CATEGORY: 'CIVIC_DATA_CATEGORY_PROHIBITED',
  SUBJECT_TYPE: 'CIVIC_SUBJECT_TYPE_NOT_ALLOWED',
  LIVE_TRADING_CAPABILITY_INACTIVE: 'SKYREY_EXCHANGE_LIVE_TRADING_INACTIVE',
  EXCHANGE_LIVE_LICENSE_REQUIRED: 'skyrey-exchange-live-trading LICENSE_REQUIRED',
  JURISDICTION_DIGITAL_ASSETS: 'SKYREY_JURISDICTION_DIGITAL_ASSETS_DENIED',
} as const);

function evaluateVerificationEligible(input: {
  readonly memberAgeYears: number;
  readonly residency: Residency;
  readonly jurisdiction: Jurisdiction;
}): { readonly eligible: boolean; readonly reasonCodes: readonly string[] } {
  const reasonCodes: string[] = [];
  if (input.memberAgeYears < 18) {
    reasonCodes.push(CIVIC_POLICY_REASON_CODES.UNDER_18);
  }
  if (!jurisdictionCivicVerificationEnabled(input.jurisdiction)) {
    reasonCodes.push(CIVIC_POLICY_REASON_CODES.JURISDICTION_DISABLED);
  } else if (String(input.residency) !== String(input.jurisdiction)) {
    reasonCodes.push(CIVIC_POLICY_REASON_CODES.JURISDICTION_DISABLED);
  }
  return Object.freeze({
    eligible: reasonCodes.length === 0,
    reasonCodes: Object.freeze([...reasonCodes]),
  });
}

export function evaluateCivicPolicyFacts(action: ProposedCivicAction): EvaluatedCivicPolicyFacts {
  const reasonCodes: string[] = [];

  if (action.kind === 'skyrey_trading') {
    const liveEnv = action.liveEnv ?? {};
    const exchangeLive = isLiveCapabilityActive(SKYREY_LIVE_CAPABILITY_IDS.exchangeLiveTrading, liveEnv);
    if (action.tradingProfile === 'simulation' || action.tradingProfile === 'testnet') {
      return Object.freeze({
        verificationEligible: true,
        prohibitedDataCategoryRequested: false,
        subjectTypeAllowed: true,
        skyreyTradingEligible: true,
        skyreyExchangeLiveActive: exchangeLive,
        reasonCodes: Object.freeze([]),
      });
    }
    if (!exchangeLive) {
      reasonCodes.push(CIVIC_POLICY_REASON_CODES.LIVE_TRADING_CAPABILITY_INACTIVE);
    }
    if (!action.jurisdictionDigitalAssetsPermitted) {
      reasonCodes.push(CIVIC_POLICY_REASON_CODES.JURISDICTION_DIGITAL_ASSETS);
    }
    return Object.freeze({
      verificationEligible: true,
      prohibitedDataCategoryRequested: false,
      subjectTypeAllowed: true,
      skyreyTradingEligible: reasonCodes.length === 0,
      skyreyExchangeLiveActive: exchangeLive,
      reasonCodes: Object.freeze([...reasonCodes]),
    });
  }

  const verification = evaluateVerificationEligible({
    memberAgeYears: action.memberAgeYears,
    residency: action.residency,
    jurisdiction: action.jurisdiction,
  });
  reasonCodes.push(...verification.reasonCodes);

  const subjectTypeAllowed =
    action.kind === 'civic_right_of_reply'
      ? isCivicSubjectTypeAllowed(action.subjectType)
      : isCivicSubjectTypeAllowed(action.subjectType);
  if (!subjectTypeAllowed) {
    reasonCodes.push(CIVIC_POLICY_REASON_CODES.SUBJECT_TYPE);
  }

  let prohibitedDataCategoryRequested = false;
  if (action.kind === 'civic_verification' && isProhibitedCivicDataCategory(action.dataCategory)) {
    prohibitedDataCategoryRequested = true;
    reasonCodes.push(CIVIC_POLICY_REASON_CODES.PROHIBITED_DATA_CATEGORY);
  }

  return Object.freeze({
    verificationEligible: verification.eligible,
    prohibitedDataCategoryRequested,
    subjectTypeAllowed,
    skyreyTradingEligible: false,
    skyreyExchangeLiveActive: false,
    reasonCodes: Object.freeze([...reasonCodes]),
  });
}

/** Kernel policy fact map fragment for civic / SkyRey pack rules. */
export type SkyreyCivicKernelFactMap = Readonly<{
  readonly 'civic.verification.eligible': boolean;
  readonly 'civic.data.categoryProhibited': boolean;
  readonly 'civic.subject.typeAllowed': boolean;
  readonly 'skyrey.trading.eligible': boolean;
  readonly 'capability.enabled': boolean;
  readonly 'capability.environment': SkyreyTradingProfile | 'simulation';
}>;

export type SkyreyCivicKernelFactsInput = Readonly<{
  readonly verificationEligible: boolean;
  readonly prohibitedDataCategoryRequested: boolean;
  readonly subjectTypeAllowed: boolean;
  readonly skyreyTradingEligible: boolean;
  readonly skyreyExchangeLiveActive: boolean;
  readonly tradingProfile: SkyreyTradingProfile | 'simulation';
}>;

export function skyreyCivicKernelFactsFromProposedAction(
  action: ProposedCivicAction,
): SkyreyCivicKernelFactsInput {
  const evaluated = evaluateCivicPolicyFacts(action);
  const tradingProfile = action.kind === 'skyrey_trading' ? action.tradingProfile : 'simulation';
  return Object.freeze({
    verificationEligible: evaluated.verificationEligible,
    prohibitedDataCategoryRequested: evaluated.prohibitedDataCategoryRequested,
    subjectTypeAllowed: evaluated.subjectTypeAllowed,
    skyreyTradingEligible: evaluated.skyreyTradingEligible,
    skyreyExchangeLiveActive: evaluated.skyreyExchangeLiveActive,
    tradingProfile,
  });
}

export function civicKernelFactsFromProposedAction(action: ProposedCivicAction): SkyreyCivicKernelFactMap {
  const evaluated = evaluateCivicPolicyFacts(action);
  const tradingProfile = action.kind === 'skyrey_trading' ? action.tradingProfile : 'simulation';
  return Object.freeze({
    'civic.verification.eligible': evaluated.verificationEligible,
    'civic.data.categoryProhibited': evaluated.prohibitedDataCategoryRequested,
    'civic.subject.typeAllowed': evaluated.subjectTypeAllowed,
    'skyrey.trading.eligible': evaluated.skyreyTradingEligible,
    'capability.enabled': evaluated.skyreyExchangeLiveActive,
    'capability.environment': tradingProfile,
  });
}

export type CivicVerificationIntentPayload = Readonly<{
  readonly subjectType: string;
  readonly subjectId: string;
  readonly claimRef: string;
  readonly dataCategory: string;
  readonly jurisdiction: string;
}>;

export type CivicRightOfReplyIntentPayload = Readonly<{
  readonly subjectType: string;
  readonly subjectId: string;
  readonly replyRef: string;
  readonly jurisdiction: string;
}>;

export type SkyreyExchangeOrderIntentPayload = Readonly<{
  readonly tradingProfile: SkyreyTradingProfile;
  readonly instrumentRef: string;
  readonly jurisdiction: string;
  readonly operation: SkyreyConsumerTradingOperation;
}>;

/** Structural match to `packages/permissions` ActionIntent; civic-integrity does not import permissions. */
export type CivicKernelActionIntent<TPayload = unknown> = Readonly<{
  readonly id: string;
  readonly actionType: string;
  readonly payload: TPayload;
  readonly idempotencyKey: string;
  readonly actorId: string;
  readonly requestedAt: UtcInstant;
  readonly purpose: string;
}>;

/**
 * Pure helper: materialize an ActionIntent-shaped request for Kernel submission.
 * Does not import the Kernel and does not issue Execution Authority.
 */
export function materializeCivicActionIntent(
  action: ProposedCivicAction,
): CivicKernelActionIntent<
  CivicVerificationIntentPayload | CivicRightOfReplyIntentPayload | SkyreyExchangeOrderIntentPayload
> {
  if (action.kind === 'civic_verification') {
    return Object.freeze({
      id: `civic:verify:${action.idempotencyKey}`,
      actionType: CIVIC_VERIFICATION_ACTION_TYPE,
      actorId: action.actorId,
      idempotencyKey: action.idempotencyKey,
      requestedAt: action.requestedAt,
      purpose: 'ACCESS_REQUEST',
      payload: Object.freeze({
        subjectType: action.subjectType,
        subjectId: action.subjectId,
        claimRef: action.claimRef,
        dataCategory: action.dataCategory,
        jurisdiction: String(action.jurisdiction),
      }),
    });
  }
  if (action.kind === 'civic_right_of_reply') {
    return Object.freeze({
      id: `civic:reply:${action.idempotencyKey}`,
      actionType: CIVIC_RIGHT_OF_REPLY_ACTION_TYPE,
      actorId: action.actorId,
      idempotencyKey: action.idempotencyKey,
      requestedAt: action.requestedAt,
      purpose: 'ACCESS_REQUEST',
      payload: Object.freeze({
        subjectType: action.subjectType,
        subjectId: action.subjectId,
        replyRef: action.replyRef,
        jurisdiction: String(action.jurisdiction),
      }),
    });
  }
  return Object.freeze({
    id: `skyrey:trade:${action.idempotencyKey}`,
    actionType: SKYREY_EXCHANGE_ORDER_ACTION_TYPE,
    actorId: action.actorId,
    idempotencyKey: action.idempotencyKey,
    requestedAt: action.requestedAt,
    purpose: 'CUSTOMER_DIGITAL_ASSET',
    payload: Object.freeze({
      tradingProfile: action.tradingProfile,
      instrumentRef: action.instrumentRef,
      jurisdiction: String(action.jurisdiction),
      operation: action.operation,
    }),
  });
}

/** Default simulation timestamp for tests and fixtures. */
export const CIVIC_POLICY_FIXTURE_NOW = asUtcInstant('2026-06-01T12:00:00.000Z');