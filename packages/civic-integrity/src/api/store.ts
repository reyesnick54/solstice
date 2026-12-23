import type { UtcInstant } from '@solstice/domain';

import type { EvidenceVault } from '@solstice/evidence';
import { bindIdempotencyKey, IdempotencyStore, type IdempotencyResolveOutcome } from './idempotency.ts';

import type { CivicClaimDossier } from '../claim-engine/claim-context.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { SkyreyTradingProfile } from '../policy/facts.ts';
import { mapApiSourcesToCitations, type CivicApiSourceRef } from './citations.ts';
import type { StoredChallengeRow, StoredRebuttalRow } from './types.ts';

type UrlFixture = Readonly<{ readonly snapshotDigest: string; readonly byteLength: bigint; readonly labelUtf8: string }>;

type Timeline<T> = readonly Readonly<{ readonly recordedAt: UtcInstant; readonly value: T }>[];

function latestAsOf<T>(timeline: Timeline<T>, asOfUtc: UtcInstant): T | null {
  const asOf = requireCanonicalCegUtcInstant(asOfUtc);
  const asOfMs = Date.parse(asOf);
  let selected: T | null = null;
  for (const row of timeline) {
    const ms = Date.parse(row.recordedAt);
    if (ms <= asOfMs) {
      selected = row.value;
    }
  }
  return selected;
}

export type CivicAnchoredRecordSnapshot = Readonly<{
  readonly graphDigest: string;
  readonly evidenceBatchRoot: string | null;
  readonly merkleLeafCount: number;
}>;

export type CivicIntegrityApiStore = {
  readonly tradingProfile: SkyreyTradingProfile;
  readonly evidenceVault: EvidenceVault;
  readonly idempotency: IdempotencyStore;
  upsertDossier(dossier: CivicClaimDossier, recordedAt: UtcInstant): void;
  dossierAsOf(claimId: string, asOfUtc: UtcInstant): CivicClaimDossier | null;
  setAnchoredRecordSnapshot(claimId: string, snapshot: CivicAnchoredRecordSnapshot, recordedAt: UtcInstant): void;
  anchoredRecordAsOf(claimId: string, asOfUtc: UtcInstant): CivicAnchoredRecordSnapshot | null;
  registerUrlFixture(url: string, fixture: UrlFixture): void;
  storeUploadedDocument(digest: string, contentUtf8: string): void;
  appendRebuttal(row: StoredRebuttalRow, filedAtUtc: UtcInstant): void;
  rebuttalsAsOf(claimId: string, asOfUtc: UtcInstant): readonly StoredRebuttalRow[];
  rebuttalByIdAsOf(rebuttalId: string, asOfUtc: UtcInstant): StoredRebuttalRow | null;
  appendChallenge(row: StoredChallengeRow, filedAtUtc: UtcInstant): void;
  challengesAsOf(claimId: string, asOfUtc: UtcInstant): readonly StoredChallengeRow[];
  challengeByIdAsOf(challengeId: string, asOfUtc: UtcInstant): StoredChallengeRow | null;
  rememberIdempotentResponse(input: {
    readonly key: string;
    readonly actor: string;
    readonly operation: string;
    readonly canonicalContent: string;
    readonly responseJson: string;
  }): 'STORED' | 'REPLAY' | 'CONFLICT';
  resolveIdempotentRequest(input: {
    readonly key: string;
    readonly actor: string;
    readonly operation: string;
    readonly canonicalContent: string;
  }): IdempotencyResolveOutcome;
  resolveSources(sources: readonly CivicApiSourceRef[]): ReturnType<typeof mapApiSourcesToCitations>;
  noteRate(bucket: string, atMs: number): number;
  markRebuttalAnchored(rebuttalId: string, evidenceAnchorTxId: string, batchId: string, recordedAt: UtcInstant): void;
  markChallengeAnchored(challengeId: string, evidenceAnchorTxId: string, batchId: string, recordedAt: UtcInstant): void;
};

export function createCivicIntegrityApiStore(input: {
  readonly tradingProfile: SkyreyTradingProfile;
  readonly evidenceVault: EvidenceVault;
}): CivicIntegrityApiStore {
  const dossierTimeline = new Map<string, Timeline<CivicClaimDossier>>();
  const anchoredTimeline = new Map<string, Timeline<CivicAnchoredRecordSnapshot>>();
  const rebuttalTimeline = new Map<string, Timeline<StoredRebuttalRow>>();
  const challengeTimeline = new Map<string, Timeline<StoredChallengeRow>>();
  const rebuttalIndex = new Map<string, string>();
  const challengeIndex = new Map<string, string>();
  const urlFixtures = new Map<string, UrlFixture>();
  const uploads = new Map<string, string>();
  const rateBuckets = new Map<string, number[]>();
  const idempotency = new IdempotencyStore();

  function appendTimeline<T>(map: Map<string, Timeline<T>>, key: string, recordedAt: UtcInstant, value: T): void {
    const instant = requireCanonicalCegUtcInstant(recordedAt);
    const prev = map.get(key) ?? [];
    map.set(key, Object.freeze([...prev, Object.freeze({ recordedAt: instant, value })]));
  }

  return Object.freeze({
    tradingProfile: input.tradingProfile,
    evidenceVault: input.evidenceVault,
    idempotency,
    upsertDossier(dossier, recordedAt) {
      const claimId = dossier.context.claim.claimId as string;
      appendTimeline(dossierTimeline, claimId, recordedAt, dossier);
    },
    dossierAsOf(claimId, asOfUtc) {
      return latestAsOf(dossierTimeline.get(claimId) ?? [], asOfUtc);
    },
    setAnchoredRecordSnapshot(claimId, snapshot, recordedAt) {
      appendTimeline(anchoredTimeline, claimId, recordedAt, snapshot);
    },
    anchoredRecordAsOf(claimId, asOfUtc) {
      return latestAsOf(anchoredTimeline.get(claimId) ?? [], asOfUtc);
    },
    registerUrlFixture(url, fixture) {
      urlFixtures.set(url, Object.freeze(fixture));
    },
    storeUploadedDocument(digest, contentUtf8) {
      uploads.set(digest, contentUtf8);
      input.evidenceVault.seal('cip.untrusted_upload.v1', {
        digest,
        byteLength: new TextEncoder().encode(contentUtf8).byteLength,
      });
    },
    appendRebuttal(row, filedAtUtc) {
      rebuttalIndex.set(row.view.rebuttalId, row.view.claimId);
      appendTimeline(rebuttalTimeline, row.view.claimId, filedAtUtc, row);
    },
    rebuttalsAsOf(claimId, asOfUtc) {
      const timeline = rebuttalTimeline.get(claimId) ?? [];
      const asOf = requireCanonicalCegUtcInstant(asOfUtc);
      const asOfMs = Date.parse(asOf);
      const latest = new Map<string, StoredRebuttalRow>();
      for (const row of timeline) {
        if (Date.parse(row.recordedAt) > asOfMs) {
          continue;
        }
        latest.set(row.value.view.rebuttalId, row.value);
      }
      return Object.freeze([...latest.values()]);
    },
    rebuttalByIdAsOf(rebuttalId, asOfUtc) {
      const claimId = rebuttalIndex.get(rebuttalId);
      if (claimId === undefined) {
        return null;
      }
      const timeline = rebuttalTimeline.get(claimId) ?? [];
      const asOf = requireCanonicalCegUtcInstant(asOfUtc);
      const asOfMs = Date.parse(asOf);
      let selected: StoredRebuttalRow | null = null;
      for (const row of timeline) {
        if (Date.parse(row.recordedAt) > asOfMs) {
          continue;
        }
        if (row.value.view.rebuttalId === rebuttalId) {
          selected = row.value;
        }
      }
      return selected;
    },
    appendChallenge(row, filedAtUtc) {
      challengeIndex.set(row.view.challengeId, row.view.claimId);
      appendTimeline(challengeTimeline, row.view.claimId, filedAtUtc, row);
    },
    challengesAsOf(claimId, asOfUtc) {
      const timeline = challengeTimeline.get(claimId) ?? [];
      const asOf = requireCanonicalCegUtcInstant(asOfUtc);
      const asOfMs = Date.parse(asOf);
      const latest = new Map<string, StoredChallengeRow>();
      for (const row of timeline) {
        if (Date.parse(row.recordedAt) > asOfMs) {
          continue;
        }
        latest.set(row.value.view.challengeId, row.value);
      }
      return Object.freeze([...latest.values()]);
    },
    challengeByIdAsOf(challengeId, asOfUtc) {
      const claimId = challengeIndex.get(challengeId);
      if (claimId === undefined) {
        return null;
      }
      const timeline = challengeTimeline.get(claimId) ?? [];
      const asOf = requireCanonicalCegUtcInstant(asOfUtc);
      const asOfMs = Date.parse(asOf);
      let selected: StoredChallengeRow | null = null;
      for (const row of timeline) {
        if (Date.parse(row.recordedAt) > asOfMs) {
          continue;
        }
        if (row.value.view.challengeId === challengeId) {
          selected = row.value;
        }
      }
      return selected;
    },
    rememberIdempotentResponse(input) {
      return idempotency.remember(
        input.key,
        bindIdempotencyKey({
          actor: input.actor,
          operation: input.operation,
          canonicalContent: input.canonicalContent,
        }),
        input.responseJson,
      );
    },
    resolveIdempotentRequest(input) {
      return idempotency.resolve(
        input.key,
        bindIdempotencyKey({
          actor: input.actor,
          operation: input.operation,
          canonicalContent: input.canonicalContent,
        }),
      );
    },
    resolveSources(sources) {
      return mapApiSourcesToCitations({
        sources,
        resolveUrlSnapshot: (url) => {
          const fixture = urlFixtures.get(url);
          if (fixture === undefined) {
            return null;
          }
          return { snapshotDigest: fixture.snapshotDigest, byteLength: fixture.byteLength };
        },
        resolveDocumentUtf8: (digest) => uploads.get(digest) ?? null,
      });
    },
    noteRate(bucket, atMs) {
      const windowMs = 3_600_000;
      const prev = rateBuckets.get(bucket) ?? [];
      const kept = prev.filter((t) => atMs - t < windowMs);
      kept.push(atMs);
      rateBuckets.set(bucket, kept);
      return kept.length;
    },
    markRebuttalAnchored(rebuttalId, evidenceAnchorTxId, batchId, recordedAt) {
      const claimId = rebuttalIndex.get(rebuttalId);
      if (claimId === undefined) {
        return;
      }
      const timeline = rebuttalTimeline.get(claimId) ?? [];
      let last: StoredRebuttalRow | undefined;
      for (let i = timeline.length - 1; i >= 0; i -= 1) {
        const candidate = timeline[i]?.value;
        if (candidate?.view.rebuttalId === rebuttalId) {
          last = candidate;
          break;
        }
      }
      if (last === undefined) {
        return;
      }
      const anchoredView = Object.freeze({
        ...last.view,
        anchorReference: Object.freeze({
          status: 'ANCHORED' as const,
          evidenceAnchorTxId,
          batchId,
        }),
      });
      appendTimeline(rebuttalTimeline, claimId, recordedAt, Object.freeze({ ...last, view: anchoredView }));
    },
    markChallengeAnchored(challengeId, evidenceAnchorTxId, batchId, recordedAt) {
      const claimId = challengeIndex.get(challengeId);
      if (claimId === undefined) {
        return;
      }
      const timeline = challengeTimeline.get(claimId) ?? [];
      let last: StoredChallengeRow | undefined;
      for (let i = timeline.length - 1; i >= 0; i -= 1) {
        const candidate = timeline[i]?.value;
        if (candidate?.view.challengeId === challengeId) {
          last = candidate;
          break;
        }
      }
      if (last === undefined) {
        return;
      }
      const anchoredView = Object.freeze({
        ...last.view,
        anchorReference: Object.freeze({
          status: 'ANCHORED' as const,
          evidenceAnchorTxId,
          batchId,
        }),
      });
      appendTimeline(challengeTimeline, claimId, recordedAt, Object.freeze({ ...last, view: anchoredView }));
    },
  });
}

export function bindCivicIdempotency(actor: string, operation: string, canonicalContent: string) {
  return bindIdempotencyKey({ actor, operation, canonicalContent });
}