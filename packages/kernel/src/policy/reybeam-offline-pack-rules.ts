import { asUtcInstant } from '@solstice/domain';
import { hashCanonical } from './hash.ts';
import type { PolicyPredicate } from './predicates.ts';
import type { PolicyPack, PolicyPackId, PolicyRule, PolicyVersionRecord } from './types.ts';

export const REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION =
  'REYBEAM_OFFLINE_TRANSFER_SETTLEMENT' as const;

/** Reason codes sealed by the policy engine for ReyBeam offline transfer limits. */
export const REYBEAM_OFFLINE_POLICY_REASON_CODES = Object.freeze({
  DEVICE_CAP: 'REYBEAM_OFFLINE_DEVICE_CAP_EXCEEDED',
  SYNC_WINDOW: 'REYBEAM_OFFLINE_SYNC_WINDOW_COUNT_EXCEEDED',
  DELEGATION: 'REYBEAM_OFFLINE_DELEGATION_INVALID',
  CORRIDOR: 'REYBEAM_OFFLINE_CORRIDOR_DEFAULT_DENY',
});

const EFFECTIVE_FROM = asUtcInstant('2020-01-01T00:00:00.000Z');

function shellRule(jurisdiction: PolicyPackId): PolicyRule {
  const predicate: PolicyPredicate = {
    op: 'eq',
    fact: 'environment',
    value: 'simulation',
  };
  return Object.freeze({
    ruleId: 'reybeam-sim-shell-permit',
    version: '1',
    jurisdiction,
    scope: 'reybeam-offline-transfer',
    actionTypes: [REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION] as readonly string[],
    productTypes: [] as readonly string[],
    customerTypes: [] as readonly string[],
    predicate,
    effect: 'ALLOW',
    reasonCode: 'REYBEAM_OFFLINE_SIMULATION_PERMIT',
    effectiveFrom: EFFECTIVE_FROM,
    sourceReference: 'packages/reybeam/src/policy/offline-transfer-limits.ts',
    legalReviewStatus: 'RESEARCH_REQUIRED',
    overrideClass: 'REVIEWABLE',
  });
}

function reyBeamRulesForPack(packId: PolicyPackId): readonly PolicyRule[] {
  const common = {
    version: '1',
    jurisdiction: packId,
    scope: 'reybeam-offline-transfer',
    actionTypes: [REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION],
    productTypes: [] as readonly string[],
    customerTypes: [] as readonly string[],
    effectiveFrom: EFFECTIVE_FROM,
    sourceReference: 'packages/reybeam/src/policy/offline-transfer-limits.ts',
    legalReviewStatus: 'RESEARCH_REQUIRED' as const,
    overrideClass: 'HARD_BLOCK' as const,
  };

  return Object.freeze([
    shellRule(packId),
    Object.freeze({
      ...common,
      ruleId: 'reybeam-sim-single-transfer-cap',
      predicate: {
        op: 'gte',
        fact: 'amount.minorUnits',
        value: '100001',
      } satisfies PolicyPredicate,
      effect: 'BLOCK',
      reasonCode: REYBEAM_OFFLINE_POLICY_REASON_CODES.DEVICE_CAP,
    }),
    Object.freeze({
      ...common,
      ruleId: 'reybeam-sim-aggregate-device-cap',
      predicate: {
        op: 'and',
        predicates: [
          { op: 'exists', fact: 'reybeam.offline.deviceSpendAfterMinorUnits' },
          { op: 'gte', fact: 'reybeam.offline.deviceSpendAfterMinorUnits', value: '100001' },
        ],
      } satisfies PolicyPredicate,
      effect: 'BLOCK',
      reasonCode: REYBEAM_OFFLINE_POLICY_REASON_CODES.DEVICE_CAP,
    }),
    Object.freeze({
      ...common,
      ruleId: 'reybeam-sim-sync-window-count',
      predicate: {
        op: 'and',
        predicates: [
          { op: 'exists', fact: 'reybeam.offline.beamsInSyncWindow' },
          { op: 'gte', fact: 'reybeam.offline.beamsInSyncWindow', value: '10' },
        ],
      } satisfies PolicyPredicate,
      effect: 'BLOCK',
      reasonCode: REYBEAM_OFFLINE_POLICY_REASON_CODES.SYNC_WINDOW,
    }),
    Object.freeze({
      ...common,
      ruleId: 'reybeam-sim-delegation-inactive',
      predicate: {
        op: 'and',
        predicates: [
          { op: 'exists', fact: 'reybeam.offline.delegationActive' },
          { op: 'eq', fact: 'reybeam.offline.delegationActive', value: false },
        ],
      } satisfies PolicyPredicate,
      effect: 'BLOCK',
      reasonCode: REYBEAM_OFFLINE_POLICY_REASON_CODES.DELEGATION,
    }),
    Object.freeze({
      ...common,
      ruleId: 'reybeam-sim-corridor-default-deny',
      predicate: {
        op: 'and',
        predicates: [
          { op: 'exists', fact: 'corridor.id' },
          {
            op: 'or',
            predicates: [
              { op: 'missing', fact: 'corridor.simulationEnabled' },
              { op: 'eq', fact: 'corridor.simulationEnabled', value: false },
            ],
          },
        ],
      } satisfies PolicyPredicate,
      effect: 'BLOCK',
      reasonCode: REYBEAM_OFFLINE_POLICY_REASON_CODES.CORRIDOR,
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

export function augmentPackWithReyBeamOfflineRules(pack: PolicyPack): PolicyPack {
  const extra = reyBeamRulesForPack(pack.packId);
  const versions = pack.versions.map((version) => {
    const merged = Object.freeze({
      ...version,
      rules: Object.freeze([...version.rules, ...extra]),
    });
    return rehashVersion(merged);
  });
  return Object.freeze({ ...pack, versions: Object.freeze(versions) });
}

export function augmentPacksWithReyBeamOfflineRules(
  packs: readonly PolicyPack[],
): readonly PolicyPack[] {
  return Object.freeze(packs.map(augmentPackWithReyBeamOfflineRules));
}