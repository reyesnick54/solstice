/**
 * In-memory multi-asset universe store (reference configuration only — not durable persistence).
 * Versions become immutable once referenced by a decision.
 */

import type { UtcInstant } from '@solstice/domain';

import { buildHeliosMultiAssetUniverseVersion } from './build.ts';
import type { HeliosMultiAssetUniverseVersionRecord, HeliosUniverseVersionEvidence } from './types.ts';

export class HeliosMultiAssetUniverseImmutableError extends Error {
  readonly code = 'HELIOS_UNIVERSE_VERSION_IMMUTABLE' as const;
}

export type HeliosMultiAssetUniverseStore = {
  readonly activeVersion: () => HeliosMultiAssetUniverseVersionRecord | undefined;
  readonly getVersion: (universeVersion: number) => HeliosMultiAssetUniverseVersionRecord | undefined;
  readonly listVersions: () => readonly HeliosMultiAssetUniverseVersionRecord[];
  readonly publishVersion: (input: {
    readonly cryptoVenueLiquidityRank: readonly string[];
    readonly publishedAt: UtcInstant;
  }) => HeliosMultiAssetUniverseVersionRecord;
  readonly bindVersionToDecision: (input: {
    readonly universeVersion: number;
    readonly decisionId: string;
    readonly sealedAt: UtcInstant;
  }) => HeliosUniverseVersionEvidence;
  readonly versionEvidence: () => readonly HeliosUniverseVersionEvidence[];
};

export function createHeliosMultiAssetUniverseStore(): HeliosMultiAssetUniverseStore {
  const versions = new Map<number, HeliosMultiAssetUniverseVersionRecord>();
  const evidence: HeliosUniverseVersionEvidence[] = [];
  let nextVersion = 1;
  let active: HeliosMultiAssetUniverseVersionRecord | undefined;

  const seal = (record: HeliosMultiAssetUniverseVersionRecord): HeliosMultiAssetUniverseVersionRecord =>
    Object.freeze({
      ...record,
      sealedForDecisions: true,
      decisionEvidenceRefs: Object.freeze([...record.decisionEvidenceRefs]),
      instruments: Object.freeze([...record.instruments]),
    });

  return Object.freeze({
    activeVersion() {
      return active;
    },
    getVersion(universeVersion) {
      return versions.get(universeVersion);
    },
    listVersions() {
      return Object.freeze([...versions.values()].sort((a, b) => a.universeVersion - b.universeVersion));
    },
    publishVersion(input) {
      const built = buildHeliosMultiAssetUniverseVersion({
        universeVersion: nextVersion,
        publishedAt: input.publishedAt,
        cryptoVenueLiquidityRank: input.cryptoVenueLiquidityRank,
      });
      if (active?.sealedForDecisions === false && active.contentDigest !== built.contentDigest) {
        const supersededEvidence: HeliosUniverseVersionEvidence = Object.freeze({
          evidenceRef: `evidence:helios:universe:v${String(active.universeVersion)}:superseded`,
          universeVersion: active.universeVersion,
          contentDigest: active.contentDigest,
          sealedAt: input.publishedAt,
          reason: 'VERSION_SUPERSEDED',
        });
        evidence.push(supersededEvidence);
        versions.set(active.universeVersion, seal(active));
      }
      versions.set(built.universeVersion, built);
      active = built;
      nextVersion += 1;
      return built;
    },
    bindVersionToDecision(input) {
      const existing = versions.get(input.universeVersion);
      if (!existing) {
        throw new Error(`unknown universe version ${String(input.universeVersion)}`);
      }
      const evidenceRef = `evidence:helios:universe:v${String(input.universeVersion)}:decision:${input.decisionId}`;
      if (existing.sealedForDecisions) {
        if (!existing.decisionEvidenceRefs.includes(evidenceRef)) {
          throw new HeliosMultiAssetUniverseImmutableError(
            `universe version ${String(input.universeVersion)} is immutable and cannot accept new decision bindings`,
          );
        }
        return Object.freeze({
          evidenceRef,
          universeVersion: existing.universeVersion,
          contentDigest: existing.contentDigest,
          sealedAt: input.sealedAt,
          reason: 'FIRST_DECISION_BINDING',
        });
      }
      const bound = seal(
        Object.freeze({
          ...existing,
          decisionEvidenceRefs: Object.freeze([...existing.decisionEvidenceRefs, evidenceRef]),
        }),
      );
      versions.set(existing.universeVersion, bound);
      if (active?.universeVersion === bound.universeVersion) {
        active = bound;
      }
      const record: HeliosUniverseVersionEvidence = Object.freeze({
        evidenceRef,
        universeVersion: bound.universeVersion,
        contentDigest: bound.contentDigest,
        sealedAt: input.sealedAt,
        reason: 'FIRST_DECISION_BINDING',
      });
      evidence.push(record);
      return record;
    },
    versionEvidence() {
      return Object.freeze([...evidence]);
    },
  });
}