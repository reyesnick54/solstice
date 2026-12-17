import type { UtcInstant } from '@solstice/domain';

import type { ReceiptScope } from '../receipt/scope.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';

export function messagingScopedReceipt(input: {
  readonly receipt_id: string;
  readonly object_key: string;
  readonly envelope_digest: string;
  readonly authorized_scope: ReceiptScope;
  readonly issuer_identity: string;
  readonly issuer_kind: 'TRANSPORT' | 'RECIPIENT' | 'FINANCIAL';
  readonly observation_time: UtcInstant;
  readonly evidence_ref?: string;
}): ScopedReceipt {
  const issuerKind = input.issuer_kind;
  void issuerKind;
  return Object.freeze({
    receipt_id: input.receipt_id,
    object_key: input.object_key,
    envelope_digest: input.envelope_digest,
    issuer_identity: input.issuer_identity,
    authorized_scope: input.authorized_scope,
    issuer_sequence: '1',
    observation_time: input.observation_time,
    time_quality: input.authorized_scope === 'SETTLED' ? 'AUTHORITY_ATTESTED' : 'NTP_SYNCED',
    retention_terms: { policy_id: 'reybeam/wave4-messaging', min_retention_until: null },
    result_or_evidence_reference: input.evidence_ref
      ? Object.freeze({ kind: 'evidence_ref', ref: input.evidence_ref })
      : Object.freeze({ kind: 'none' }),
    authentication: Object.freeze({
      scheme: 'sim-ed25519',
      public_key_id: `key:${input.issuer_kind.toLowerCase()}`,
      signature: `sig:${input.receipt_id}`,
    }),
  });
}