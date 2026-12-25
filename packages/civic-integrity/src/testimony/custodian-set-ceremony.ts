/**
 * Custodian-set activation ceremony (P10.5): jurisdiction/threshold posture before anchoring.
 */

import { civicRecordDigest } from '../codec/hash.ts';
import { encodeBytes, encodeString, encodeU32 } from '@solstice/sunrey-chain/blocks';

import {
  civicTestimonyCustodianSetActivationPurpose,
  type CivicAnchoredTestimonyCustodianSetActivation,
} from './anchor-purposes.ts';
import {
  TESTIMONY_CUSTODIAN_COUNT,
  TESTIMONY_CUSTODIAN_SET_MAX_AGE_DAYS_DEFAULT,
  TESTIMONY_CUSTODIAN_SHARE_INDEXES,
  TESTIMONY_SHARE_THRESHOLD,
} from './constants.ts';
import type { SimulationCustodianV1 } from './simulation-custodians.ts';

export type CustodianSetMemberPublicV1 = Readonly<{
  readonly custodianId: string;
  readonly jurisdiction: string;
  readonly operatorKind: 'SUNREY' | 'INDEPENDENT';
  readonly shareIndex: number;
  readonly kemPublicKeyBase64: string;
}>;

export type CustodianSetCeremonyRejectCode =
  | 'CUSTODIAN_COUNT'
  | 'SHARE_INDEX'
  | 'SUNREY_SHARE_LIMIT'
  | 'JURISDICTION_SPREAD'
  | 'JURISDICTION_THRESHOLD';

export type ActivateCustodianSetOutcome =
  | Readonly<{ readonly ok: true; readonly activation: CivicAnchoredTestimonyCustodianSetActivation }>
  | Readonly<{ readonly ok: false; readonly code: CustodianSetCeremonyRejectCode; readonly message: string }>;

function reject(
  code: CustodianSetCeremonyRejectCode,
  message: string,
): ActivateCustodianSetOutcome {
  return Object.freeze({ ok: false as const, code, message });
}

export function custodianSetMemberFromSimulation(row: SimulationCustodianV1): CustodianSetMemberPublicV1 {
  return Object.freeze({
    custodianId: row.custodianId,
    jurisdiction: row.jurisdiction,
    operatorKind: row.operatorKind,
    shareIndex: row.x,
    kemPublicKeyBase64: Buffer.from(row.kemPublicKey).toString('base64'),
  });
}

export function computeTestimonyCustodianSetDigest(input: Readonly<{
  readonly custodianSetId: string;
  readonly version: number;
  readonly members: readonly CustodianSetMemberPublicV1[];
}>): string {
  const sorted = [...input.members].sort((a, b) => a.custodianId.localeCompare(b.custodianId));
  const payload = Buffer.concat([
    encodeString(input.custodianSetId),
    encodeU32(input.version),
    ...sorted.map((m) =>
      Buffer.concat([
        encodeString(m.custodianId),
        encodeString(m.jurisdiction),
        encodeString(m.operatorKind),
        encodeBytes(Uint8Array.of(m.shareIndex)),
        encodeString(m.kemPublicKeyBase64),
      ]),
    ),
  ]);
  return civicRecordDigest('sunrey/civic/testimony_custodian_set/v1', {
    schemaVersion: 'cip.testimony.custodian_set.v1',
    payloadBase64: payload.toString('base64'),
  });
}

function validateCustodianSetMembers(
  members: readonly CustodianSetMemberPublicV1[],
): ActivateCustodianSetOutcome | null {
  if (members.length !== TESTIMONY_CUSTODIAN_COUNT) {
    return reject('CUSTODIAN_COUNT', `custodian set must have exactly ${TESTIMONY_CUSTODIAN_COUNT} members`);
  }
  const indexes = members.map((m) => m.shareIndex).sort((a, b) => a - b);
  const expected = [...TESTIMONY_CUSTODIAN_SHARE_INDEXES].sort((a, b) => a - b);
  if (indexes.some((x, i) => x !== expected[i])) {
    return reject('SHARE_INDEX', 'custodian share indexes must be 1..5 exactly once');
  }
  const sunreyShares = members.filter((m) => m.operatorKind === 'SUNREY').length;
  if (sunreyShares > 1) {
    return reject('SUNREY_SHARE_LIMIT', 'SunRey may hold at most one custodian share');
  }
  const jurisdictions = new Set(members.map((m) => m.jurisdiction));
  if (jurisdictions.size < 3) {
    return reject('JURISDICTION_SPREAD', 'custodian set must span at least three jurisdictions');
  }
  const byJurisdiction = new Map<string, number>();
  for (const member of members) {
    byJurisdiction.set(member.jurisdiction, (byJurisdiction.get(member.jurisdiction) ?? 0) + 1);
  }
  for (const [jurisdiction, count] of byJurisdiction) {
    if (count >= TESTIMONY_SHARE_THRESHOLD) {
      return reject(
        'JURISDICTION_THRESHOLD',
        `jurisdiction ${jurisdiction} must hold fewer than threshold shares`,
      );
    }
  }
  return null;
}

export function activateTestimonyCustodianSet(input: Readonly<{
  readonly custodianSetId: string;
  readonly version: number;
  readonly activatedAtUtc: string;
  readonly members: readonly CustodianSetMemberPublicV1[];
}>): ActivateCustodianSetOutcome {
  const invalid = validateCustodianSetMembers(input.members);
  if (invalid) {
    return invalid;
  }
  const setDigest = computeTestimonyCustodianSetDigest({
    custodianSetId: input.custodianSetId,
    version: input.version,
    members: input.members,
  });
  const purpose = civicTestimonyCustodianSetActivationPurpose({
    custodianSetId: input.custodianSetId,
    version: input.version,
  });
  const activation: CivicAnchoredTestimonyCustodianSetActivation = Object.freeze({
    schemaId: 'sunrey.civic_integrity.testimony_custodian_set_activation.v1',
    custodianSetId: input.custodianSetId,
    version: input.version,
    setDigest,
    activatedAtUtc: input.activatedAtUtc,
    purpose,
  });
  return Object.freeze({ ok: true as const, activation });
}

export function testimonyCustodianSetRotationDue(input: Readonly<{
  readonly activatedAtUtc: string;
  readonly nowUtc: string;
  readonly maxAgeDays?: number;
}>): boolean {
  const maxDays = input.maxAgeDays ?? TESTIMONY_CUSTODIAN_SET_MAX_AGE_DAYS_DEFAULT;
  const activated = Date.parse(input.activatedAtUtc);
  const now = Date.parse(input.nowUtc);
  if (!Number.isFinite(activated) || !Number.isFinite(now)) {
    throw new RangeError('activatedAtUtc and nowUtc must be valid ISO-8601 timestamps');
  }
  const ageMs = now - activated;
  return ageMs > maxDays * 24 * 60 * 60 * 1000;
}

export function maxSharesCompulsibleInJurisdiction(
  members: readonly CustodianSetMemberPublicV1[],
  jurisdiction: string,
): number {
  return members.filter((m) => m.jurisdiction === jurisdiction).length;
}