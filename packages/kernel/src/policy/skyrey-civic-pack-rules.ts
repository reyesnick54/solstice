import { asUtcInstant } from '@solstice/domain';
import { hashCanonical } from './hash.ts';
import type { PolicyPredicate } from './predicates.ts';
import {
  CIVIC_POLICY_REASON_CODES,
  CIVIC_RIGHT_OF_REPLY_ACTION_TYPE,
  CIVIC_VERIFICATION_ACTION_TYPE,
  SKYREY_EXCHANGE_ORDER_ACTION_TYPE,
} from '@solstice/civic-integrity';
import type { PolicyPack, PolicyPackId, PolicyRule, PolicyVersionRecord } from './types.ts';

const EFFECTIVE_FROM = asUtcInstant('2020-01-01T00:00:00.000Z');

export const SKYREY_CIVIC_POLICY_REASON_CODES = Object.freeze({
  ...CIVIC_POLICY_REASON_CODES,
  NOT_ELIGIBLE: 'CIVIC_VERIFICATION_NOT_ELIGIBLE',
  TRADING_NOT_ELIGIBLE: 'SKYREY_TRADING_NOT_ELIGIBLE',
});

const CIVIC_ACTION_TYPES = Object.freeze([
  CIVIC_VERIFICATION_ACTION_TYPE,
  CIVIC_RIGHT_OF_REPLY_ACTION_TYPE,
] as const);

function shellRule(jurisdiction: PolicyPackId): PolicyRule {
  const predicate: PolicyPredicate = {
    op: 'eq',
    fact: 'environment',
    value: 'simulation',
  };
  return Object.freeze({
    ruleId: 'skyrey-civic-sim-shell-permit',
    version: '1',
    jurisdiction,
    scope: 'skyrey-civic-integrity',
    actionTypes: [...CIVIC_ACTION_TYPES, SKYREY_EXCHANGE_ORDER_ACTION_TYPE] as readonly string[],
    productTypes: [] as readonly string[],
    customerTypes: [] as readonly string[],
    predicate,
    effect: 'ALLOW',
    reasonCode: 'SKYREY_CIVIC_SIMULATION_PERMIT',
    effectiveFrom: EFFECTIVE_FROM,
    sourceReference: 'packages/civic-integrity/src/policy/facts.ts',
    legalReviewStatus: 'RESEARCH_REQUIRED',
    overrideClass: 'REVIEWABLE',
  });
}

function civicRulesForPack(packId: PolicyPackId): readonly PolicyRule[] {
  const common = {
    version: '1',
    jurisdiction: packId,
    scope: 'skyrey-civic-integrity',
    productTypes: [] as readonly string[],
    customerTypes: [] as readonly string[],
    effectiveFrom: EFFECTIVE_FROM,
    sourceReference: 'packages/civic-integrity/src/policy/facts.ts',
    legalReviewStatus: 'RESEARCH_REQUIRED' as const,
    overrideClass: 'HARD_BLOCK' as const,
  };

  return Object.freeze([
    shellRule(packId),
    Object.freeze({
      ...common,
      ruleId: 'skyrey-civic-under-18-or-jurisdiction',
      actionTypes: CIVIC_ACTION_TYPES,
      predicate: {
        op: 'eq',
        fact: 'civic.verification.eligible',
        value: false,
      } satisfies PolicyPredicate,
      effect: 'BLOCK',
      reasonCode: SKYREY_CIVIC_POLICY_REASON_CODES.JURISDICTION_DISABLED,
    }),
    Object.freeze({
      ...common,
      ruleId: 'skyrey-civic-prohibited-data-category',
      actionTypes: [CIVIC_VERIFICATION_ACTION_TYPE],
      predicate: {
        op: 'eq',
        fact: 'civic.data.categoryProhibited',
        value: true,
      } satisfies PolicyPredicate,
      effect: 'BLOCK',
      reasonCode: SKYREY_CIVIC_POLICY_REASON_CODES.PROHIBITED_DATA_CATEGORY,
    }),
    Object.freeze({
      ...common,
      ruleId: 'skyrey-civic-subject-type',
      actionTypes: CIVIC_ACTION_TYPES,
      predicate: {
        op: 'eq',
        fact: 'civic.subject.typeAllowed',
        value: false,
      } satisfies PolicyPredicate,
      effect: 'BLOCK',
      reasonCode: SKYREY_CIVIC_POLICY_REASON_CODES.SUBJECT_TYPE,
    }),
    Object.freeze({
      ...common,
      ruleId: 'skyrey-exchange-live-license-required',
      actionTypes: [SKYREY_EXCHANGE_ORDER_ACTION_TYPE],
      predicate: {
        op: 'eq',
        fact: 'capability.environment',
        value: 'live',
      } satisfies PolicyPredicate,
      effect: 'BLOCK',
      reasonCode: CIVIC_POLICY_REASON_CODES.EXCHANGE_LIVE_LICENSE_REQUIRED,
    }),
    Object.freeze({
      ...common,
      ruleId: 'skyrey-live-trading-capability-required',
      actionTypes: [SKYREY_EXCHANGE_ORDER_ACTION_TYPE],
      predicate: {
        op: 'and',
        predicates: [
          { op: 'eq', fact: 'capability.environment', value: 'live' },
          {
            op: 'or',
            predicates: [
              { op: 'missing', fact: 'capability.enabled' },
              { op: 'eq', fact: 'capability.enabled', value: false },
            ],
          },
        ],
      } satisfies PolicyPredicate,
      effect: 'BLOCK',
      reasonCode: SKYREY_CIVIC_POLICY_REASON_CODES.LIVE_TRADING_CAPABILITY_INACTIVE,
    }),
    Object.freeze({
      ...common,
      ruleId: 'skyrey-live-trading-jurisdiction-digital-assets',
      actionTypes: [SKYREY_EXCHANGE_ORDER_ACTION_TYPE],
      predicate: {
        op: 'and',
        predicates: [
          { op: 'eq', fact: 'capability.environment', value: 'live' },
          { op: 'eq', fact: 'skyrey.trading.eligible', value: false },
        ],
      } satisfies PolicyPredicate,
      effect: 'BLOCK',
      reasonCode: SKYREY_CIVIC_POLICY_REASON_CODES.TRADING_NOT_ELIGIBLE,
    }),
    Object.freeze({
      ...common,
      ruleId: 'skyrey-trading-profile-deny-live-ineligible',
      actionTypes: [SKYREY_EXCHANGE_ORDER_ACTION_TYPE],
      predicate: {
        op: 'and',
        predicates: [
          { op: 'in', fact: 'capability.environment', values: ['testnet', 'simulation'] },
          { op: 'eq', fact: 'skyrey.trading.eligible', value: false },
        ],
      } satisfies PolicyPredicate,
      effect: 'BLOCK',
      reasonCode: SKYREY_CIVIC_POLICY_REASON_CODES.TRADING_NOT_ELIGIBLE,
    }),
  ]);
}

function rehashVersion(version: PolicyVersionRecord): PolicyVersionRecord {
  return Object.freeze({
    ...version,
    contentHash: hashCanonical({
      packId: version.packId,
      version: version.version,
      lifecycle: version.lifecycle,
      legalReviewStatus: version.legalReviewStatus,
      effectiveFrom: version.effectiveFrom,
      effectiveUntil: version.effectiveUntil ?? null,
      rules: version.rules,
      screeningRequirements: version.screeningRequirements,
    }),
  });
}

export function augmentPackWithSkyreyCivicRules(pack: PolicyPack): PolicyPack {
  const extra = civicRulesForPack(pack.packId);
  const versions = pack.versions.map((version) => {
    const merged = Object.freeze({
      ...version,
      rules: Object.freeze([...version.rules, ...extra]),
    });
    return rehashVersion(merged);
  });
  return Object.freeze({ ...pack, versions: Object.freeze(versions) });
}

export function augmentPacksWithSkyreyCivicRules(packs: readonly PolicyPack[]): readonly PolicyPack[] {
  return Object.freeze(packs.map(augmentPackWithSkyreyCivicRules));
}