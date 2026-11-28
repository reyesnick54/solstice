import type { Clock } from '../../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../../evidence/src/vault.ts';

import type { InstitutionalFinancialMessage } from '../canonical-message.ts';
import type { MessageLineageRecord } from '../lineage.ts';
import { ATLAS_FRAMEWORK_ID, ATLAS_FRAMEWORK_VERSION } from '../flags.ts';

export function sealAtlasInboundEvidence(
  vault: EvidenceVault,
  clock: Clock,
  input: {
    readonly message: InstitutionalFinancialMessage;
    readonly lineage: MessageLineageRecord;
    readonly rawPayloadSha256: string;
  },
): string {
  const record = vault.seal('ATLAS_ISO20022_INBOUND', {
    frameworkId: ATLAS_FRAMEWORK_ID,
    frameworkVersion: ATLAS_FRAMEWORK_VERSION,
    sealedAt: clock.now(),
    messageId: input.message.messageId,
    institutionId: input.message.institutionId,
    isoFamily: input.message.isoFamily,
    isoVersion: input.message.isoVersion,
    lineageParentMessageId: input.lineage.parentMessageId,
    originalPayloadSha256: input.lineage.originalPayloadSha256,
    canonicalSnapshotSha256: input.lineage.canonicalSnapshotSha256,
    rawPayloadSha256: input.rawPayloadSha256,
  });
  return record.evidenceId;
}