import { protocolMoneyFromMoney, type ProtocolMoneyAmount } from '../amounts.ts';
import { createCorrelationBundle } from '../correlation/correlation.ts';
import { Money } from '@solstice/money';
import { objectCommitmentId } from '../serialization/hash.ts';
import type { SffHashDomain } from '../serialization/domains.ts';
import { SFF_PROTOCOL_VERSION, sffObjectSchema } from '../version.ts';

export const FIXTURE_INSTANT = '2026-01-15T12:00:00.000Z';
export const FIXTURE_EXPIRES = '2026-01-15T12:05:00.000Z';
export const FIXTURE_NONCE = 'fixture-nonce-001-abc';
export const FIXTURE_ACTOR_ID = 'actor_fixture_alice';
export const FIXTURE_CORRIDOR = 'sff-test-corridor';

export const FIXTURE_REPLAY = Object.freeze({
  nonce: FIXTURE_NONCE,
  issuedAt: FIXTURE_INSTANT,
  expiresAt: FIXTURE_EXPIRES,
});

export const FIXTURE_AMOUNT: ProtocolMoneyAmount = protocolMoneyFromMoney(
  Money.fromMinorUnits(250_000n, 'USD'),
);

export const FIXTURE_CORRELATION = createCorrelationBundle({
  bundleId: 'corr_bundle_fixture_001',
  economicMessageId: 'msg_fixture_001',
  userOrAgentIntentId: 'intent_fixture_001',
  financialAuthorizationId: null,
  reservationId: null,
  executionId: null,
  externalSettlementId: null,
  accountingEntryIds: Object.freeze([]),
  evidenceIds: Object.freeze([]),
  finalReceiptId: null,
  createdAt: FIXTURE_INSTANT,
});

export const FIXTURE_ECONOMIC_INTENT_RECORD = Object.freeze({
  schema: sffObjectSchema('economic-intent'),
  protocolVersion: SFF_PROTOCOL_VERSION,
  objectId: 'pending',
  commitmentId: 'pending',
  privacyClass: 'CUSTOMER_SENSITIVE',
  correlation: FIXTURE_CORRELATION,
  replay: FIXTURE_REPLAY,
  createdAt: FIXTURE_INSTANT,
  actionType: 'CUSTOMER_TRANSFER',
  purposeCode: 'CUSTOMER_TRANSFER',
  actorId: FIXTURE_ACTOR_ID,
  idempotencyKey: 'fixture-idempotency-key-0001',
  amount: FIXTURE_AMOUNT,
  canonicalActionIntentRef: null,
});

export const FIXTURE_ECONOMIC_INTENT_COMMITMENT_ID = objectCommitmentId(
  'SFF_ECONOMIC_INTENT_V1',
  FIXTURE_ECONOMIC_INTENT_RECORD,
);

/** Deterministic golden vector for serialization regression tests. */
export const GOLDEN_HASH_VECTORS: ReadonlyArray<{
  readonly domain: SffHashDomain;
  readonly record: Record<string, unknown>;
  readonly expectedCommitmentId: string;
}> = Object.freeze([
  Object.freeze({
    domain: 'SFF_ECONOMIC_INTENT_V1',
    record: FIXTURE_ECONOMIC_INTENT_RECORD,
    expectedCommitmentId: FIXTURE_ECONOMIC_INTENT_COMMITMENT_ID,
  }),
  Object.freeze({
    domain: 'SFF_CORRELATION_BUNDLE_V1',
    record: {
      schema: sffObjectSchema('correlation-bundle'),
      protocolVersion: SFF_PROTOCOL_VERSION,
      ...FIXTURE_CORRELATION,
    },
    expectedCommitmentId: objectCommitmentId('SFF_CORRELATION_BUNDLE_V1', {
      schema: sffObjectSchema('correlation-bundle'),
      protocolVersion: SFF_PROTOCOL_VERSION,
      bundleId: FIXTURE_CORRELATION.bundleId,
      economicMessageId: FIXTURE_CORRELATION.economicMessageId,
      userOrAgentIntentId: FIXTURE_CORRELATION.userOrAgentIntentId,
      financialAuthorizationId: FIXTURE_CORRELATION.financialAuthorizationId,
      reservationId: FIXTURE_CORRELATION.reservationId,
      executionId: FIXTURE_CORRELATION.executionId,
      externalSettlementId: FIXTURE_CORRELATION.externalSettlementId,
      accountingEntryIds: FIXTURE_CORRELATION.accountingEntryIds,
      evidenceIds: FIXTURE_CORRELATION.evidenceIds,
      finalReceiptId: FIXTURE_CORRELATION.finalReceiptId,
      privacyClass: FIXTURE_CORRELATION.privacyClass,
      createdAt: FIXTURE_CORRELATION.createdAt,
    }),
  }),
]);