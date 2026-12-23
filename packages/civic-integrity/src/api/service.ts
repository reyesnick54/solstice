import { FrozenClock } from '@solstice/config';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';

import { runCivicEvidencePipeline } from '../evidence/pipeline.ts';
import { graphDigestsAtTimes } from '../evidence/rebuild.ts';
import type { InstitutionalAuthPort } from '../claim-engine/ports.ts';
import { canonicalizeCegUtcInstant, requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { SkyreyTradingProfile } from '../policy/facts.ts';
import { claimId, createProposedClaim } from '../status/status.ts';
import type { EscrowLockRegistry } from './bonds.ts';
import {
  fixtureDeveloperKeyRegistry,
  type CivicDeveloperKeyRegistry,
} from './developer-auth.ts';
import { getIntegrityChallengesHandler } from './integrity/get-challenges.ts';
import { getIntegrityClaimHandler } from './integrity/get-claim.ts';
import { getIntegrityRebuttalsHandler } from './integrity/get-rebuttals.ts';
import { postIntegrityChallengeHandler } from './integrity/post-challenge.ts';
import { postIntegrityRebuttalHandler } from './integrity/post-rebuttal.ts';
import {
  fixtureSubjectRepresentativeKeyRegistry,
  signSubjectRepresentativeRequest,
  type SubjectRepresentativeAuthHeaders,
  type SubjectRepresentativeKeyRegistry,
} from './subject-representative-signing.ts';
import { createCivicIntegrityApiStore, type CivicIntegrityApiStore } from './store.ts';

export type CivicIntegrityApiServiceOptions = Readonly<{
  readonly tradingProfile?: SkyreyTradingProfile;
  readonly nowUtc?: UtcInstant;
  readonly subjectKeyRegistry?: SubjectRepresentativeKeyRegistry;
  readonly developerRegistry?: CivicDeveloperKeyRegistry;
  readonly escrowLocks?: EscrowLockRegistry;
  readonly institutionalAuth?: InstitutionalAuthPort;
}>;

export class CivicIntegrityApiService {
  readonly store: CivicIntegrityApiStore;
  readonly subjectKeyRegistry: SubjectRepresentativeKeyRegistry;
  readonly developerRegistry: CivicDeveloperKeyRegistry;
  escrowLocks: EscrowLockRegistry;
  readonly auth: InstitutionalAuthPort;
  private readonly defaultNow: UtcInstant;
  private readonly escrowLockTable = new Map<
    string,
    Readonly<{ readonly memberId: string; readonly amountMinor: bigint }>
  >();

  constructor(options: CivicIntegrityApiServiceOptions = {}) {
    const now = options.nowUtc ?? asUtcInstant('2026-06-02T12:00:00.000Z');
    this.defaultNow = requireCanonicalCegUtcInstant(now);
    const vault = new EvidenceVault(new FrozenClock(this.defaultNow));
    this.store = createCivicIntegrityApiStore({
      tradingProfile: options.tradingProfile ?? 'testnet',
      evidenceVault: vault,
    });
    this.subjectKeyRegistry = options.subjectKeyRegistry ?? fixtureSubjectRepresentativeKeyRegistry();
    this.developerRegistry = options.developerRegistry ?? fixtureDeveloperKeyRegistry();
    this.escrowLocks =
      options.escrowLocks ??
      Object.freeze({
        hasEscrowLock: (expected) => {
          const row = this.escrowLockTable.get(expected.lockId);
          return (
            row !== undefined &&
            row.memberId === expected.challengerMemberId &&
            row.amountMinor === expected.amountMinor
          );
        },
      });
    this.auth =
      options.institutionalAuth ??
      Object.freeze({
        verifyInstitutionalChannel: (proof) => proof.channelId.startsWith('cip.rep.'),
      });
    this.seedFixtureClaim();
  }

  now(): UtcInstant {
    return this.defaultNow;
  }

  registerEscrowLock(input: { readonly memberId: string; readonly lockId: string; readonly amountMinor: bigint }): void {
    this.escrowLockTable.set(
      input.lockId,
      Object.freeze({ memberId: input.memberId, amountMinor: input.amountMinor }),
    );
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

    const digest = 'c'.repeat(64);
    this.store.registerUrlFixture('https://fixtures.solstice/cip/source-a', {
      snapshotDigest: digest,
      byteLength: 128n,
      labelUtf8: 'fixture source bytes',
    });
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

  postRebuttal(input: {
    readonly claimId: string;
    readonly path: string;
    readonly method: string;
    readonly bodyUtf8: string;
    readonly body: unknown;
    readonly idempotencyKey: string;
    readonly representative: SubjectRepresentativeAuthHeaders;
  }) {
    return postIntegrityRebuttalHandler({
      store: this.store,
      claimId: input.claimId,
      path: input.path,
      method: input.method,
      bodyUtf8: input.bodyUtf8,
      body: input.body,
      idempotencyKey: input.idempotencyKey,
      representative: input.representative,
      keyRegistry: this.subjectKeyRegistry,
      auth: this.auth,
      nowUtc: this.defaultNow,
    });
  }

  markRebuttalAnchored(rebuttalId: string, evidenceAnchorTxId: string, batchId: string, recordedAt?: UtcInstant): void {
    this.store.markRebuttalAnchored(
      rebuttalId,
      evidenceAnchorTxId,
      batchId,
      recordedAt ?? this.defaultNow,
    );
  }

  postChallenge(input: {
    readonly claimId: string;
    readonly bodyUtf8: string;
    readonly body: unknown;
    readonly idempotencyKey: string;
    readonly developerApiKey: string;
  }) {
    return postIntegrityChallengeHandler({
      store: this.store,
      claimId: input.claimId,
      bodyUtf8: input.bodyUtf8,
      body: input.body,
      idempotencyKey: input.idempotencyKey,
      developerApiKey: input.developerApiKey,
      developerRegistry: this.developerRegistry,
      escrowLocks: this.escrowLocks,
      nowUtc: this.defaultNow,
    });
  }
}

export function fixtureRepresentativeHeaders(input: {
  readonly subjectId: string;
  readonly representativeKeyId: string;
  readonly method: string;
  readonly path: string;
  readonly bodyUtf8: string;
  readonly signedAtUtc: UtcInstant;
}): SubjectRepresentativeAuthHeaders {
  const registry = fixtureSubjectRepresentativeKeyRegistry();
  const secret = registry.resolveSharedSecretHex({
    subjectId: input.subjectId,
    representativeKeyId: input.representativeKeyId,
  });
  if (secret === null) {
    throw new Error('fixture representative key missing');
  }
  const signatureHex = signSubjectRepresentativeRequest({
    method: input.method,
    path: input.path,
    bodyUtf8: input.bodyUtf8,
    signedAtUtc: input.signedAtUtc,
    subjectId: input.subjectId,
    representativeKeyId: input.representativeKeyId,
    sharedSecretHex: secret,
  });
  return Object.freeze({
    subjectId: input.subjectId,
    representativeKeyId: input.representativeKeyId,
    signedAtUtc: requireCanonicalCegUtcInstant(input.signedAtUtc),
    signatureHex,
  });
}