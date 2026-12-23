import type { UtcInstant } from '@solstice/domain';

import type { CivicClaimDossier } from '../claim-engine/claim-context.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { SkyreyTradingProfile } from '../policy/facts.ts';
import type { StoredChallengeRow, StoredRebuttalRow } from './types.ts';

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
  upsertDossier(dossier: CivicClaimDossier, recordedAt: UtcInstant): void;
  dossierAsOf(claimId: string, asOfUtc: UtcInstant): CivicClaimDossier | null;
  setAnchoredRecordSnapshot(claimId: string, snapshot: CivicAnchoredRecordSnapshot, recordedAt: UtcInstant): void;
  anchoredRecordAsOf(claimId: string, asOfUtc: UtcInstant): CivicAnchoredRecordSnapshot | null;
  appendRebuttal(row: StoredRebuttalRow, filedAtUtc: UtcInstant): void;
  rebuttalsAsOf(claimId: string, asOfUtc: UtcInstant): readonly StoredRebuttalRow[];
  appendChallenge(row: StoredChallengeRow, filedAtUtc: UtcInstant): void;
  challengesAsOf(claimId: string, asOfUtc: UtcInstant): readonly StoredChallengeRow[];
};

export function createCivicIntegrityApiStore(input: {
  readonly tradingProfile: SkyreyTradingProfile;
}): CivicIntegrityApiStore {
  const dossierTimeline = new Map<string, Timeline<CivicClaimDossier>>();
  const anchoredTimeline = new Map<string, Timeline<CivicAnchoredRecordSnapshot>>();
  const rebuttalTimeline = new Map<string, Timeline<StoredRebuttalRow>>();
  const challengeTimeline = new Map<string, Timeline<StoredChallengeRow>>();

  function appendTimeline<T>(map: Map<string, Timeline<T>>, key: string, recordedAt: UtcInstant, value: T): void {
    const instant = requireCanonicalCegUtcInstant(recordedAt);
    const prev = map.get(key) ?? [];
    map.set(key, Object.freeze([...prev, Object.freeze({ recordedAt: instant, value })]));
  }

  return Object.freeze({
    tradingProfile: input.tradingProfile,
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
    appendRebuttal(row, filedAtUtc) {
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
    appendChallenge(row, filedAtUtc) {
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
  });
}