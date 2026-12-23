import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import { runClaimEngineFixturePipeline, type ClaimEnginePipelineResult } from '../../claim-engine/batch-fixture-pipeline.ts';
import { CIVIC_WIRE_FIXTURES } from '../../events/fixtures.ts';
import type { CivicSourceAdmissionRecord } from '../../sources/types.ts';
import { wave4SourceAdmissions } from '../../sources/fixtures.ts';
import {
  createInMemoryMeasureStore,
  projectAnchoredRecords,
  wave8AnchoredFixtureRecords,
  type MeasureStoreSnapshot,
} from '../../measures/index.ts';
import type { InMemoryMeasureStore } from '../../measures/store.ts';

export type IntegrityFixtureCatalog = Readonly<{
  readonly claimPipeline: ClaimEnginePipelineResult;
  readonly measureSnapshot: MeasureStoreSnapshot;
  readonly measureStore: InMemoryMeasureStore;
  readonly sources: readonly CivicSourceAdmissionRecord[];
  readonly wireGateClaimId: string;
}>;

let catalogPromise: Promise<IntegrityFixtureCatalog> | null = null;

export function resetIntegrityFixtureCatalogForTests(): void {
  catalogPromise = null;
}

export function loadIntegrityFixtureCatalog(): Promise<IntegrityFixtureCatalog> {
  if (!catalogPromise) {
    catalogPromise = (async () => {
      const clock = new FrozenClock(asUtcInstant('2026-06-15T12:00:00.000Z'));
      const claimPipeline = runClaimEngineFixturePipeline(clock);
      const measureSnapshot = await projectAnchoredRecords(wave8AnchoredFixtureRecords());
      const measureStore = createInMemoryMeasureStore(measureSnapshot);
      return Object.freeze({
        claimPipeline,
        measureSnapshot,
        measureStore,
        sources: wave4SourceAdmissions(),
        wireGateClaimId: CIVIC_WIRE_FIXTURES.claim.claimId,
      });
    })();
  }
  return catalogPromise;
}