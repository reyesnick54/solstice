import { sha256Hex } from '@solstice/security';

import type { AcceptDraft } from './accept-types.ts';

export function computeAcceptPayloadDigest(draft: AcceptDraft): string {
  const material = JSON.stringify({
    acceptId: draft.acceptId,
    objectKey: draft.objectKey,
    envelopeDigest: draft.envelopeDigest,
    receiptId: draft.receipt.receipt_id,
    issuerKind: draft.issuerKind,
    authorizedScope: draft.receipt.authorized_scope,
    issuerSequence: draft.receipt.issuer_sequence,
  });
  return sha256Hex(material);
}