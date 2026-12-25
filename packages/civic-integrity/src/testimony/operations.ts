import { civicRecordDigest } from '../codec/hash.ts';
import { civicEvidenceAnchorPurpose } from '../evidence/anchor.ts';
import { appendTestimonyAuditEvent } from './audit-trail.ts';
import { assertTestimonyVaultUsable } from './capability.ts';
import type { TestimonyVaultContext } from './context.ts';
import type { Result } from '@solstice/domain';
import { testimonyErr, testimonyOk } from './errors.ts';
import type { TestimonyVaultError } from './errors.ts';
import { sealTestimonyAtPartner } from './envelope.ts';
import type { TestimonyPlaintext } from './plaintext.ts';
import { TESTIMONY_MIN_CUSTODIAN_JURISDICTIONS, TESTIMONY_SHAMIR_SHARE_COUNT } from './params.ts';
import type {
  TestimonyCustodianSetRecord,
  TestimonyMonthBucket,
  TestimonyPartnerRegistration,
  TestimonyPublicCommitment,
} from './types-public.ts';

async function withGate<T>(
  ctx: TestimonyVaultContext,
  run: () => Promise<Result<T, TestimonyVaultError>>,
): Promise<Result<T, TestimonyVaultError>> {
  const gate = assertTestimonyVaultUsable(ctx);
  if (!gate.ok) {
    return gate;
  }
  return run();
}

export async function registerTestimonyPartner(
  ctx: TestimonyVaultContext,
  input: { readonly partnerId: string; readonly agreementDigest: string; readonly registeredAtUtc: string },
): Promise<Result<TestimonyPartnerRegistration, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    const row: TestimonyPartnerRegistration = Object.freeze({ ...input });
    await ctx.ports.partners.register(row);
    await appendTestimonyAuditEvent(ctx, {
      eventId: `partner:${input.partnerId}`,
      kind: 'PARTNER_REGISTERED',
      atUtc: input.registeredAtUtc,
      commitmentDigest: input.agreementDigest,
      partnerId: input.partnerId,
      custodianSetId: null,
    });
    return testimonyOk(row);
  });
}

export async function intakeSealedTestimony(
  ctx: TestimonyVaultContext,
  input: {
    readonly testimonyId: string;
    readonly partnerId: string;
    readonly custodianSetId: string;
    readonly custodianSetVersion: number;
    readonly intakeAtUtc: string;
    readonly monthBucket: string;
    readonly plaintext: TestimonyPlaintext;
    readonly commitmentKey: Uint8Array;
    readonly contentSalt: Uint8Array;
  },
): Promise<Result<TestimonyPublicCommitment, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    const bundle = sealTestimonyAtPartner({
      testimonyId: input.testimonyId,
      partnerId: input.partnerId,
      custodianSetId: input.custodianSetId,
      custodianSetVersion: input.custodianSetVersion,
      monthBucket: input.monthBucket,
      commitmentKey: input.commitmentKey,
      contentSalt: input.contentSalt,
      plaintext: input.plaintext,
    });
    const publicCommitment: TestimonyPublicCommitment = Object.freeze({
      commitmentDigest: bundle.publicAnchor.testimonyCommitmentDigest,
      partnerId: bundle.publicAnchor.partnerId,
      custodianSetId: bundle.publicAnchor.custodianSetId,
      custodianSetVersion: bundle.publicAnchor.custodianSetVersion,
      monthBucket: bundle.publicAnchor.monthBucket as TestimonyMonthBucket,
    });
    await ctx.ports.intake.saveSealed(publicCommitment);
    await appendTestimonyAuditEvent(ctx, {
      eventId: `intake:${publicCommitment.commitmentDigest}`,
      kind: 'INTAKE_SEALED',
      atUtc: input.intakeAtUtc,
      commitmentDigest: publicCommitment.commitmentDigest,
      partnerId: input.partnerId,
      custodianSetId: input.custodianSetId,
    });
    return testimonyOk(publicCommitment);
  });
}

export async function anchorTestimonyCommitment(
  ctx: TestimonyVaultContext,
  input: { readonly commitment: TestimonyPublicCommitment; readonly anchoredAtUtc: string },
): Promise<Result<{ readonly anchorDigest: string }, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    const anchorDigest = civicRecordDigest('sunrey/civic/testimony_anchor/v1', {
      ...input.commitment,
      purpose: civicEvidenceAnchorPurpose(`testimony:${input.commitment.commitmentDigest}`),
      anchoredAtUtc: input.anchoredAtUtc,
    });
    await ctx.ports.anchors.anchor(input.commitment, anchorDigest);
    await appendTestimonyAuditEvent(ctx, {
      eventId: `anchor:${input.commitment.commitmentDigest}`,
      kind: 'ANCHOR_RECORDED',
      atUtc: input.anchoredAtUtc,
      commitmentDigest: input.commitment.commitmentDigest,
      partnerId: input.commitment.partnerId,
      custodianSetId: input.commitment.custodianSetId,
    });
    return testimonyOk(Object.freeze({ anchorDigest }));
  });
}

export async function activateTestimonyCustodianSet(
  ctx: TestimonyVaultContext,
  input: {
    readonly custodianSetId: string;
    readonly version: number;
    readonly custodianOrgIds: readonly string[];
    readonly jurisdictionCodes: readonly string[];
    readonly activatedAtUtc: string;
  },
): Promise<Result<TestimonyCustodianSetRecord, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    if (input.custodianOrgIds.length !== TESTIMONY_SHAMIR_SHARE_COUNT) {
      return testimonyErr('INVALID_INPUT', 'custodian set requires five organisations');
    }
    const jurisdictions = new Set(input.jurisdictionCodes);
    if (jurisdictions.size < TESTIMONY_MIN_CUSTODIAN_JURISDICTIONS) {
      return testimonyErr('INVALID_INPUT', 'custodian set requires at least three jurisdictions');
    }
    const row: TestimonyCustodianSetRecord = Object.freeze({
      custodianSetId: input.custodianSetId,
      version: input.version,
      custodianOrgIds: Object.freeze([...input.custodianOrgIds]),
      jurisdictionCodes: Object.freeze([...input.jurisdictionCodes]),
      active: true,
    });
    await ctx.ports.custodianSets.save(row);
    await appendTestimonyAuditEvent(ctx, {
      eventId: `custodian:${input.custodianSetId}:v${input.version}`,
      kind: 'CUSTODIAN_SET_ACTIVATED',
      atUtc: input.activatedAtUtc,
      commitmentDigest: null,
      partnerId: null,
      custodianSetId: input.custodianSetId,
    });
    return testimonyOk(row);
  });
}

export async function runTestimonyCeremony(
  ctx: TestimonyVaultContext,
  input: { readonly ceremonyId: string; readonly atUtc: string; readonly custodianSetId: string },
): Promise<Result<{ readonly ceremonyDigest: string }, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    const ceremonyDigest = civicRecordDigest('sunrey/civic/testimony_ceremony/v1', input);
    await appendTestimonyAuditEvent(ctx, {
      eventId: input.ceremonyId,
      kind: 'CEREMONY_COMPLETED',
      atUtc: input.atUtc,
      commitmentDigest: ceremonyDigest,
      partnerId: null,
      custodianSetId: input.custodianSetId,
    });
    return testimonyOk(Object.freeze({ ceremonyDigest }));
  });
}

export async function rotateTestimonyShares(
  ctx: TestimonyVaultContext,
  input: { readonly custodianSetId: string; readonly atUtc: string },
): Promise<Result<{ readonly rotationDigest: string }, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    const rotationDigest = civicRecordDigest('sunrey/civic/testimony_rotation/v1', input);
    await appendTestimonyAuditEvent(ctx, {
      eventId: `rotation:${input.custodianSetId}:${input.atUtc}`,
      kind: 'SHARES_ROTATED',
      atUtc: input.atUtc,
      commitmentDigest: rotationDigest,
      partnerId: null,
      custodianSetId: input.custodianSetId,
    });
    return testimonyOk(Object.freeze({ rotationDigest }));
  });
}

export async function requestTestimonyDecryption(
  ctx: TestimonyVaultContext,
  input: { readonly requestId: string; readonly commitmentDigest: string; readonly atUtc: string },
): Promise<Result<{ readonly requestDigest: string }, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    const requestDigest = civicRecordDigest('sunrey/civic/testimony_decrypt_req/v1', input);
    await appendTestimonyAuditEvent(ctx, {
      eventId: input.requestId,
      kind: 'DECRYPTION_REQUESTED',
      atUtc: input.atUtc,
      commitmentDigest: input.commitmentDigest,
      partnerId: null,
      custodianSetId: null,
    });
    return testimonyOk(Object.freeze({ requestDigest }));
  });
}

export async function aggregateTestimonyReleases(
  ctx: TestimonyVaultContext,
  input: { readonly aggregateId: string; readonly monthBucket: string; readonly kThreshold: number; readonly atUtc: string },
): Promise<Result<{ readonly aggregateDigest: string }, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    const aggregateDigest = civicRecordDigest('sunrey/civic/testimony_aggregate/v1', input);
    await appendTestimonyAuditEvent(ctx, {
      eventId: input.aggregateId,
      kind: 'AGGREGATE_COMPUTED',
      atUtc: input.atUtc,
      commitmentDigest: aggregateDigest,
      partnerId: null,
      custodianSetId: null,
    });
    return testimonyOk(Object.freeze({ aggregateDigest }));
  });
}

export async function releaseTestimonyAggregate(
  ctx: TestimonyVaultContext,
  input: { readonly aggregateId: string; readonly gateDecisionDigest: string; readonly atUtc: string },
): Promise<Result<{ readonly releaseDigest: string }, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    const releaseDigest = civicRecordDigest('sunrey/civic/testimony_release/v1', input);
    await appendTestimonyAuditEvent(ctx, {
      eventId: `release:${input.aggregateId}`,
      kind: 'AGGREGATE_RELEASED',
      atUtc: input.atUtc,
      commitmentDigest: releaseDigest,
      partnerId: null,
      custodianSetId: null,
    });
    return testimonyOk(Object.freeze({ releaseDigest }));
  });
}

export async function withdrawTestimonyPartner(
  ctx: TestimonyVaultContext,
  input: { readonly partnerId: string; readonly atUtc: string },
): Promise<Result<void, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    await appendTestimonyAuditEvent(ctx, {
      eventId: `withdraw:${input.partnerId}`,
      kind: 'PARTNER_WITHDRAWN',
      atUtc: input.atUtc,
      commitmentDigest: null,
      partnerId: input.partnerId,
      custodianSetId: null,
    });
    return testimonyOk(undefined);
  });
}

export async function placeTestimonyHold(
  ctx: TestimonyVaultContext,
  input: { readonly holdId: string; readonly commitmentDigest: string; readonly atUtc: string },
): Promise<Result<void, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    await appendTestimonyAuditEvent(ctx, {
      eventId: input.holdId,
      kind: 'HOLD_PLACED',
      atUtc: input.atUtc,
      commitmentDigest: input.commitmentDigest,
      partnerId: null,
      custodianSetId: null,
    });
    return testimonyOk(undefined);
  });
}

export async function runTestimonyRetention(
  ctx: TestimonyVaultContext,
  input: { readonly runId: string; readonly atUtc: string },
): Promise<Result<void, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    await appendTestimonyAuditEvent(ctx, {
      eventId: input.runId,
      kind: 'RETENTION_RUN',
      atUtc: input.atUtc,
      commitmentDigest: null,
      partnerId: null,
      custodianSetId: null,
    });
    return testimonyOk(undefined);
  });
}

export async function exportTestimonyPartnerBundle(
  ctx: TestimonyVaultContext,
  input: { readonly partnerId: string; readonly exportId: string; readonly atUtc: string },
): Promise<Result<{ readonly exportDigest: string }, TestimonyVaultError>> {
  return withGate(ctx, async () => {
    const exportDigest = civicRecordDigest('sunrey/civic/testimony_partner_export/v1', input);
    await appendTestimonyAuditEvent(ctx, {
      eventId: input.exportId,
      kind: 'PARTNER_EXPORT',
      atUtc: input.atUtc,
      commitmentDigest: exportDigest,
      partnerId: input.partnerId,
      custodianSetId: null,
    });
    return testimonyOk(Object.freeze({ exportDigest }));
  });
}

/** Pure helper: digest chain order key for replay (allowlisted from gate AST test). */
export function testimonyAuditSortKey(eventId: string): string {
  return eventId;
}