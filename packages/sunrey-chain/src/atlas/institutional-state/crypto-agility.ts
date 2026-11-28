import {
  ATLAS_CRYPTOGRAPHIC_AGILITY_NOTICE,
  ATLAS_SUPPORTED_COMMITMENT_ALGORITHMS,
  type AtlasCommitmentAlgorithmId,
} from './constants.ts';
import type { CryptoAgilityDescriptor } from './types.ts';

export function describeCryptoAgility(
  activeAlgorithmId: AtlasCommitmentAlgorithmId,
  migrationTargetAlgorithmId: AtlasCommitmentAlgorithmId | null = null,
): CryptoAgilityDescriptor {
  if (!(ATLAS_SUPPORTED_COMMITMENT_ALGORITHMS as readonly string[]).includes(activeAlgorithmId)) {
    throw new TypeError(`unsupported active algorithm: ${activeAlgorithmId}`);
  }
  if (
    migrationTargetAlgorithmId !== null &&
    !(ATLAS_SUPPORTED_COMMITMENT_ALGORITHMS as readonly string[]).includes(migrationTargetAlgorithmId)
  ) {
    throw new TypeError(`unsupported migration target: ${migrationTargetAlgorithmId}`);
  }
  return Object.freeze({
    activeAlgorithmId,
    migrationTargetAlgorithmId,
    independentlyAssessedPostQuantum: false,
    notice: ATLAS_CRYPTOGRAPHIC_AGILITY_NOTICE,
  });
}

export function canMigrateCommitment(
  from: AtlasCommitmentAlgorithmId,
  to: AtlasCommitmentAlgorithmId,
): boolean {
  if (from === to) {
    return true;
  }
  return from === 'SHA256_COMMIT_V1' && to === 'SHA256_COMMIT_V1_PQ_READY';
}