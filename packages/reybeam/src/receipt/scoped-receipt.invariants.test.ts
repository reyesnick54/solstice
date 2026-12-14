import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  emptyScopedReceiptAggregate,
  ingestScopedReceipt,
  validateScopedReceipt,
  validateScopedReceiptsOutOfOrder,
  type ScopedReceipt,
} from './scoped-receipt.ts';

const DIGEST = 'a'.repeat(64);
const OBS = asUtcInstant('2026-01-15T12:00:00.000Z');

function baseReceipt(
  overrides: Partial<ScopedReceipt> & Pick<ScopedReceipt, 'authorized_scope' | 'issuer_sequence' | 'receipt_id'>,
): ScopedReceipt {
  const defaults: ScopedReceipt = {
    receipt_id: overrides.receipt_id,
    object_key: 'obj:wave0-demo',
    envelope_digest: DIGEST,
    issuer_identity: 'issuer:default',
    authorized_scope: overrides.authorized_scope,
    issuer_sequence: overrides.issuer_sequence,
    observation_time: OBS,
    time_quality: 'NTP_SYNCED',
    retention_terms: { policy_id: 'reybeam/wave0', min_retention_until: null },
    result_or_evidence_reference: { kind: 'none' },
    authentication: {
      scheme: 'sim-ed25519',
      public_key_id: 'key:test',
      signature: 'sig:test',
    },
  };
  return { ...defaults, ...overrides };
}

describe('ReyBeam scoped receipt invariants', () => {
  it('rejects a transport issuer asserting PAYMENT_ACCEPTED or SETTLED', () => {
    for (const scope of ['PAYMENT_ACCEPTED', 'SETTLED'] as const) {
      const receipt = baseReceipt({
        receipt_id: `rcpt-transport-${scope}`,
        authorized_scope: scope,
        issuer_sequence: '1',
        issuer_identity: 'issuer:relay',
      });
      const result = validateScopedReceipt(receipt, 'TRANSPORT');
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.error.code, 'RECEIPT_SCOPE_ISSUER_MISMATCH');
        assert.equal(result.error.scope, scope);
        assert.equal(result.error.issuer_kind, 'TRANSPORT');
      }
    }
  });

  it('validates receipts out of arrival order without prior chain context', () => {
    const receipts = [
      baseReceipt({
        receipt_id: 'rcpt-3',
        authorized_scope: 'CLOUD_STORED',
        issuer_sequence: '3',
        issuer_identity: 'issuer:relay',
      }),
      baseReceipt({
        receipt_id: 'rcpt-1',
        authorized_scope: 'LOCAL_QUEUED',
        issuer_sequence: '1',
        issuer_identity: 'issuer:relay',
      }),
      baseReceipt({
        receipt_id: 'rcpt-2',
        authorized_scope: 'RELAY_STORED',
        issuer_sequence: '2',
        issuer_identity: 'issuer:relay',
      }),
    ];

    const shuffled = [receipts[0]!, receipts[2]!, receipts[1]!];
    const validated = validateScopedReceiptsOutOfOrder(shuffled, () => 'TRANSPORT');
    assert.equal(validated.ok, true);
    if (validated.ok) {
      assert.equal(validated.value.length, 3);
    }
  });

  it('rejects a later transport receipt that downgrades an earlier financial outcome', () => {
    let aggregate = emptyScopedReceiptAggregate('obj:wave0-demo');

    const financial = baseReceipt({
      receipt_id: 'rcpt-fin-1',
      authorized_scope: 'PAYMENT_ACCEPTED',
      issuer_sequence: '10',
      issuer_identity: 'issuer:kernel-bridge',
      result_or_evidence_reference: { kind: 'outcome', outcome: 'PAYMENT_ACCEPTED' },
    });
    const accepted = ingestScopedReceipt(aggregate, financial, 'FINANCIAL');
    assert.equal(accepted.ok, true);
    if (accepted.ok) {
      aggregate = accepted.value;
      assert.equal(aggregate.financial_outcome?.scope, 'PAYMENT_ACCEPTED');
    }

    const transportDowngrade = baseReceipt({
      receipt_id: 'rcpt-transport-downgrade',
      authorized_scope: 'RELAY_STORED',
      issuer_sequence: '11',
      issuer_identity: 'issuer:relay',
      observation_time: asUtcInstant('2026-01-15T12:05:00.000Z'),
      result_or_evidence_reference: { kind: 'outcome', outcome: 'PAYMENT_REVERSED' },
    });
    const downgraded = ingestScopedReceipt(aggregate, transportDowngrade, 'TRANSPORT');
    assert.equal(downgraded.ok, false);
    if (!downgraded.ok) {
      assert.equal(downgraded.error.code, 'FINANCIAL_OUTCOME_DOWNGRADE');
    }

    assert.equal(aggregate.financial_outcome?.scope, 'PAYMENT_ACCEPTED');
  });
});