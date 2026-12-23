import { FrozenClock } from '@solstice/config';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import { runCivicEvidencePipeline } from '../evidence/pipeline.ts';
import { graphDigestsAtTimes } from '../evidence/rebuild.ts';
import { canonicalizeCegUtcInstant, requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { SkyreyTradingProfile } from '../policy/facts.ts';
import { claimId, createProposedClaim } from '../status/status.ts';
import { getIntegrityChallengesHandler } from './integrity/get-challenges.ts';
import { getIntegrityClaimHandler } from './integrity/get-claim.ts';
import { getIntegrityRebuttalsHandler } from './integrity/get-rebuttals.ts';
import { createCivicIntegrityApiStore, type CivicIntegrityApiStore } from './store.ts';

export type CivicIntegrityApiServiceOptions = Readonly<{
  readonly tradingProfile?: SkyreyTradingProfile;
  readonly nowUtc?: UtcInstant;
}>;

export class CivicIntegrityApiService {
  readonly store: CivicIntegrityApiStore;
  private readonly defaultNow: UtcInstant;

  constructor(options: CivicIntegrityApiServiceOptions = {}) {
    const now = options.nowUtc ?? asUtcInstant('2026-06-02T12:00:00.000Z');
    this.defaultNow = requireCanonicalCegUtcInstant(now);
    this.store = createCivicIntegrityApiStore({
      tradingProfile: options.tradingProfile ?? 'testnet',
    });
    this.seedFixtureClaim();
  }

  now(): UtcInstant {
    return this.defaultNow;
  }

  private seedFixtureClaim(): void {
    const recordedAt = canonicalizeCegUtcInstant(new Date(Date.parse(this.defaultNow) - 60_000).toISOString());
    const id = claimId('civic.claim.api.fixture.001');
    let claim = createProposedClaim({ claimId: id, recordedAt });
    claim = Object.freeze({
      ...claim,
      status: 'CORROBORATED',
      statusHistory: Object.freeze([
        ...claim.statusHistory,
        Object.freeze({
          status: 'CORROBORATED' as const,
          recordedAt,
          gateDecisionRef: 'gate.fixture.001',
        }),
      ]),
    });
    const dossier = Object.freeze({
      context: Object.freeze({
        claim,
        subjectKind: 'INSTITUTION' as const,
        subjectId: 'inst.fixture.alpina.finance',
        proposalRecordedAt: recordedAt,
      }),
      rebuttals: Object.freeze([]),
      thirdPartyChallenges: Object.freeze([]),
    });
    this.store.upsertDossier(dossier, recordedAt);

    const clock = new FrozenClock(recordedAt);
    const pipeline = runCivicEvidencePipeline(clock);
    const digestMap = graphDigestsAtTimes(pipeline.graph, [recordedAt]);
    const graphDigest = digestMap.get(recordedAt as string) ?? '';
    const firstBatch = pipeline.anchoredBatches[0];
    let merkleLeafCount = 0;
    for (const batch of pipeline.anchoredBatches) {
      merkleLeafCount += pipeline.anchoredBatchLeaves.get(batch.batchId)?.length ?? 0;
    }
    this.store.setAnchoredRecordSnapshot(
      id as string,
      Object.freeze({
        graphDigest,
        evidenceBatchRoot: firstBatch?.batchRoot ?? null,
        merkleLeafCount,
      }),
      recordedAt,
    );
  }

  parseAsOf(queryAsOf: string | undefined): UtcInstant {
    if (queryAsOf === undefined || queryAsOf === '') {
      return this.defaultNow;
    }
    return canonicalizeCegUtcInstant(queryAsOf);
  }

  getClaim(claimIdValue: string, asOfUtc: UtcInstant) {
    return getIntegrityClaimHandler({
      store: this.store,
      claimId: claimIdValue,
      asOfUtc,
    });
  }

  getRebuttals(claimIdValue: string, asOfUtc: UtcInstant) {
    return getIntegrityRebuttalsHandler({ store: this.store, claimId: claimIdValue, asOfUtc });
  }

  getChallenges(claimIdValue: string, asOfUtc: UtcInstant) {
    return getIntegrityChallengesHandler({ store: this.store, claimId: claimIdValue, asOfUtc });
  }
}