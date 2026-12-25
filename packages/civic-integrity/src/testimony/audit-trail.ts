import { civicRecordDigest } from '../codec/hash.ts';
import type { TestimonyVaultContext } from './context.ts';
import { assertTestimonyVaultUsable } from './capability.ts';
import type { Result } from '@solstice/domain';

import { testimonyErr, testimonyOk } from './errors.ts';
import type { TestimonyVaultError } from './errors.ts';

export const TESTIMONY_AUDIT_SCHEMA = 'cip.testimony.audit_event.v1' as const;

export type TestimonyAuditEventKind =
  | 'PARTNER_REGISTERED'
  | 'INTAKE_SEALED'
  | 'ANCHOR_RECORDED'
  | 'CUSTODIAN_SET_ACTIVATED'
  | 'CEREMONY_COMPLETED'
  | 'SHARES_ROTATED'
  | 'DECRYPTION_REQUESTED'
  | 'AGGREGATE_COMPUTED'
  | 'AGGREGATE_RELEASED'
  | 'PARTNER_WITHDRAWN'
  | 'HOLD_PLACED'
  | 'RETENTION_RUN'
  | 'PARTNER_EXPORT';

export type TestimonyAuditEventV1 = Readonly<{
  readonly schemaVersion: typeof TESTIMONY_AUDIT_SCHEMA;
  readonly eventId: string;
  readonly kind: TestimonyAuditEventKind;
  readonly atUtc: string;
  readonly commitmentDigest: string | null;
  readonly partnerId: string | null;
  readonly custodianSetId: string | null;
  readonly eventDigest: string;
}>;

function sealAuditEvent(
  partial: Omit<TestimonyAuditEventV1, 'eventDigest' | 'schemaVersion'>,
): TestimonyAuditEventV1 {
  const body = {
    schemaVersion: TESTIMONY_AUDIT_SCHEMA,
    ...partial,
  };
  const eventDigest = civicRecordDigest('sunrey/civic/testimony_audit/v1', body);
  return Object.freeze({ ...body, eventDigest });
}

export async function appendTestimonyAuditEvent(
  ctx: TestimonyVaultContext,
  input: Omit<TestimonyAuditEventV1, 'eventDigest' | 'schemaVersion'>,
): Promise<Result<TestimonyAuditEventV1, TestimonyVaultError>> {
  const gate = assertTestimonyVaultUsable(ctx);
  if (!gate.ok) {
    return gate;
  }
  const event = sealAuditEvent(input);
  await ctx.ports.audit.append(event);
  return testimonyOk(event);
}

export async function listTestimonyAuditTrail(
  ctx: TestimonyVaultContext,
): Promise<Result<readonly TestimonyAuditEventV1[], TestimonyVaultError>> {
  const gate = assertTestimonyVaultUsable(ctx);
  if (!gate.ok) {
    return gate;
  }
  const rows = await ctx.ports.audit.list();
  return testimonyOk(rows);
}

export function verifyTestimonyAuditChain(events: readonly TestimonyAuditEventV1[]): Result<void, TestimonyVaultError> {
  for (const event of events) {
    const expected = civicRecordDigest('sunrey/civic/testimony_audit/v1', {
      schemaVersion: event.schemaVersion,
      eventId: event.eventId,
      kind: event.kind,
      atUtc: event.atUtc,
      commitmentDigest: event.commitmentDigest,
      partnerId: event.partnerId,
      custodianSetId: event.custodianSetId,
    });
    if (expected !== event.eventDigest) {
      return testimonyErr('INVALID_INPUT', `audit digest mismatch for ${event.eventId}`);
    }
  }
  return testimonyOk(undefined);
}