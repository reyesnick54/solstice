import type { EvidenceVault } from '@solstice/evidence';
import type {
  ReyBeamOpsEvidencePort,
  ReyBeamOpsEvidenceRef,
  ReyBeamOpsEvidenceSealInput,
} from '@solstice/reybeam';

export function createReyBeamOpsEvidenceVaultPort(vault: EvidenceVault): ReyBeamOpsEvidencePort {
  return Object.freeze({
    seal(input: ReyBeamOpsEvidenceSealInput): ReyBeamOpsEvidenceRef {
      const record = vault.seal(input.kind, {
        observed_at: input.observed_at,
        ...input.payload,
      });
      return Object.freeze({
        evidenceId: record.evidenceId,
        kind: input.kind,
      });
    },
  });
}