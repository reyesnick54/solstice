/**
 * Differential-privacy budget ledger for published civic aggregates (Wave 7 P7.8).
 * Accounting only — noise generation stays off consensus via OpenDP when wired.
 * No floating point; ε in Q32.32 fixed point (scale 2^32, floor on multiply).
 */

import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import {
  SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1,
  type SkyReyPrivacyDpParameterSet,
} from './params.ts';

export const Q32_SCALE = 4_294_967_296n;

export type DpBudgetScope = Readonly<{
  readonly datasetId: string;
  readonly purposeId: string;
  readonly epochId: string;
}>;

export type DpBudgetConsumeInput = Readonly<{
  readonly scope: DpBudgetScope;
  readonly releaseId: string;
  readonly epsilonDeltaQ32: bigint;
  readonly queryClass: string;
  readonly consumedAtUtc: UtcInstant;
}>;

export type DpBudgetEventV1 = Readonly<{
  readonly schemaVersion: 'cip.privacy.dp_budget_event.v1';
  readonly sequence: number;
  readonly scope: DpBudgetScope;
  readonly releaseId: string;
  readonly epsilonDeltaQ32: string;
  readonly epsilonConsumedQ32: string;
  readonly epsilonLimitQ32: string;
  readonly queryClass: string;
  readonly consumedAtUtc: UtcInstant;
  readonly eventDigest: string;
}>;

export type DpBudgetHeadV1 = Readonly<{
  readonly schemaVersion: 'cip.privacy.dp_budget_head.v1';
  readonly scope: DpBudgetScope;
  readonly epsilonConsumedQ32: string;
  readonly epsilonLimitQ32: string;
  readonly releaseCount: number;
  readonly tailEventDigest: string;
  readonly headDigest: string;
}>;

export type DpBudgetFailure = Readonly<{
  readonly code: 'EPSILON_EXCEEDED' | 'LIFETIME_EPSILON_EXCEEDED' | 'RELEASE_COUNT_EXCEEDED' | 'INVALID_EPSILON';
  readonly message: string;
}>;

function scopeKey(scope: DpBudgetScope): string {
  return `${scope.datasetId}\0${scope.purposeId}\0${scope.epochId}`;
}

function lifetimeScopeKey(scope: DpBudgetScope): string {
  return `${scope.datasetId}\0${scope.purposeId}`;
}

function assertPositiveEpsilonQ32(epsilonDeltaQ32: bigint): void {
  if (epsilonDeltaQ32 <= 0n || epsilonDeltaQ32 > Q32_SCALE * 100n) {
    throw new Error('epsilonDeltaQ32 must be positive and bounded');
  }
}

export function dpBudgetHeadDigest(head: Omit<DpBudgetHeadV1, 'headDigest'>): string {
  return civicRecordDigest('sunrey/civic/dp_budget_head/v1', {
    schemaVersion: head.schemaVersion,
    scope: head.scope,
    epsilonConsumedQ32: head.epsilonConsumedQ32,
    epsilonLimitQ32: head.epsilonLimitQ32,
    releaseCount: head.releaseCount,
    tailEventDigest: head.tailEventDigest,
  });
}

export class SkyReyDpBudgetLedger {
  private readonly params: SkyReyPrivacyDpParameterSet;
  private readonly events = new Map<string, DpBudgetEventV1[]>();
  private readonly consumed = new Map<string, bigint>();
  private readonly lifetimeConsumed = new Map<string, bigint>();
  private readonly releaseCounts = new Map<string, number>();

  constructor(params: SkyReyPrivacyDpParameterSet = SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1) {
    this.params = params;
  }

  head(scope: DpBudgetScope): DpBudgetHeadV1 {
    const key = scopeKey(scope);
    const epsilonConsumedQ32 = this.consumed.get(key) ?? 0n;
    const events = this.events.get(key) ?? [];
    const tailEventDigest =
      events.length === 0 ? '0'.repeat(64) : events[events.length - 1]!.eventDigest;
    const partial = {
      schemaVersion: 'cip.privacy.dp_budget_head.v1' as const,
      scope: Object.freeze({ ...scope }),
      epsilonConsumedQ32: epsilonConsumedQ32.toString(),
      epsilonLimitQ32: this.params.defaultEpsilonLimitQ32.toString(),
      releaseCount: this.releaseCounts.get(key) ?? 0,
      tailEventDigest,
    };
    return Object.freeze({
      ...partial,
      headDigest: dpBudgetHeadDigest(partial),
    });
  }

  consume(
    input: DpBudgetConsumeInput,
  ): { readonly ok: true; readonly event: DpBudgetEventV1 } | { readonly ok: false; readonly error: DpBudgetFailure } {
    try {
      assertPositiveEpsilonQ32(input.epsilonDeltaQ32);
    } catch {
      return {
        ok: false,
        error: { code: 'INVALID_EPSILON', message: 'epsilonDeltaQ32 out of bounds' },
      };
    }
    const key = scopeKey(input.scope);
    const prior = this.consumed.get(key) ?? 0n;
    const next = prior + input.epsilonDeltaQ32;
    if (next > this.params.defaultEpsilonLimitQ32) {
      return {
        ok: false,
        error: {
          code: 'EPSILON_EXCEEDED',
          message: `ε budget exhausted for ${input.scope.datasetId}/${input.scope.epochId}`,
        },
      };
    }
    const lifetimeKey = lifetimeScopeKey(input.scope);
    const priorLifetime = this.lifetimeConsumed.get(lifetimeKey) ?? 0n;
    const nextLifetime = priorLifetime + input.epsilonDeltaQ32;
    if (nextLifetime > this.params.lifetimeEpsilonLimitQ32) {
      return {
        ok: false,
        error: {
          code: 'LIFETIME_EPSILON_EXCEEDED',
          message: `lifetime ε budget exhausted for ${input.scope.datasetId}/${input.scope.purposeId}`,
        },
      };
    }
    const releaseCount = (this.releaseCounts.get(key) ?? 0) + 1;
    if (releaseCount > this.params.maxReleasesPerEpoch) {
      return {
        ok: false,
        error: {
          code: 'RELEASE_COUNT_EXCEEDED',
          message: `release count cap ${this.params.maxReleasesPerEpoch} exceeded`,
        },
      };
    }
    const list = this.events.get(key) ?? [];
    const sequence = list.length;
    const consumedAtUtc = requireCanonicalCegUtcInstant(input.consumedAtUtc);
    const eventDigest = civicRecordDigest('sunrey/civic/dp_budget_event/v1', {
      sequence,
      scope: input.scope,
      releaseId: input.releaseId,
      epsilonDeltaQ32: input.epsilonDeltaQ32.toString(),
      epsilonConsumedQ32: next.toString(),
      epsilonLimitQ32: this.params.defaultEpsilonLimitQ32.toString(),
      queryClass: input.queryClass,
      consumedAtUtc,
      prev: sequence === 0 ? '0'.repeat(64) : list[sequence - 1]!.eventDigest,
    });
    const event = Object.freeze({
      schemaVersion: 'cip.privacy.dp_budget_event.v1' as const,
      sequence,
      scope: Object.freeze({ ...input.scope }),
      releaseId: input.releaseId,
      epsilonDeltaQ32: input.epsilonDeltaQ32.toString(),
      epsilonConsumedQ32: next.toString(),
      epsilonLimitQ32: this.params.defaultEpsilonLimitQ32.toString(),
      queryClass: input.queryClass,
      consumedAtUtc,
      eventDigest,
    });
    list.push(event);
    this.events.set(key, list);
    this.consumed.set(key, next);
    this.lifetimeConsumed.set(lifetimeKey, nextLifetime);
    this.releaseCounts.set(key, releaseCount);
    return { ok: true, event };
  }

  lifetimeHead(scope: Pick<DpBudgetScope, 'datasetId' | 'purposeId'>): bigint {
    return this.lifetimeConsumed.get(`${scope.datasetId}\0${scope.purposeId}`) ?? 0n;
  }

  eventsFor(scope: DpBudgetScope): readonly DpBudgetEventV1[] {
    return Object.freeze([...(this.events.get(scopeKey(scope)) ?? [])]);
  }
}