import { createEvidenceVaultReadPort, type EvidenceVault } from '@solstice/evidence';
import type { ReyBeamEvidenceVaultReadPort } from '@solstice/reybeam';
import type {
  ReyBeamDurableEvidencePort,
  ReyBeamDurableEvidenceRef,
  ReyBeamDurableEvidenceSealInput,
} from '@solstice/reybeam';

function sealInputToVaultPayload(input: ReyBeamDurableEvidenceSealInput): Record<string, unknown> {
  return Object.freeze({
    object_id: input.object_id,
    object_key: input.object_key,
    envelope_digest: input.envelope_digest,
    observed_at: input.observed_at,
    ...input.payload,
  });
}

/**
 * Binds ReyBeam durable lifecycle sealing to the canonical hash-chained Evidence Vault.
 */
export function createReyBeamEvidenceVaultReadPort(vault: EvidenceVault): ReyBeamEvidenceVaultReadPort {
  return createEvidenceVaultReadPort(vault);
}

export function createReyBeamEvidenceVaultPort(vault: EvidenceVault): ReyBeamDurableEvidencePort {
  return Object.freeze({
    seal(input: ReyBeamDurableEvidenceSealInput): ReyBeamDurableEvidenceRef {
      const record = vault.seal(input.kind, sealInputToVaultPayload(input));
      return Object.freeze({
        evidenceId: record.evidenceId,
        kind: input.kind,
      });
    },
  });
}