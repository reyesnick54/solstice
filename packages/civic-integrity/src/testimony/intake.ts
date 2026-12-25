import { isLiveCapabilityActive, type LiveCapabilityEnv } from '@solstice/config';

import { SKYREY_LIVE_CAPABILITY_IDS } from '../policy/facts.ts';
import type { TestimonyIntakeBundleV1 } from './envelope.ts';
import { assertTestimonyVaultDisabledForWave10 } from './flags.ts';
import { testimonyIntakeEvidenceAnchorPayload } from './intake-anchor.ts';
import { isWave10SimulationPartnerId } from './partners.ts';
import { validateTestimonyPublicAnchor, type TestimonyPublicAnchorV1 } from './public-artifact.ts';

export type TestimonyIntakeRecordV1 = Readonly<{
  readonly schema: 'cip.testimony.intake_record.v1';
  readonly publicAnchor: TestimonyPublicAnchorV1;
  readonly testimonyId: string;
  readonly receivedAtUtc: string;
  readonly sequence: bigint;
}>;

export type TestimonyIntakeRejectCode =
  | 'VAULT_POSTURE'
  | 'UNKNOWN_PARTNER'
  | 'INVALID_PUBLIC_ANCHOR'
  | 'DUPLICATE_COMMITMENT';

export type TestimonyIntakeOutcome =
  | Readonly<{
      readonly ok: true;
      readonly record: TestimonyIntakeRecordV1;
      readonly anchor: ReturnType<typeof testimonyIntakeEvidenceAnchorPayload>;
    }>
  | Readonly<{ readonly ok: false; readonly code: TestimonyIntakeRejectCode; readonly message: string }>;

export interface TestimonyIntakeLog {
  readonly hasCommitment: (digest: string) => boolean;
  readonly append: (record: TestimonyIntakeRecordV1) => void;
  readonly list: () => readonly TestimonyIntakeRecordV1[];
}

export function createInMemoryTestimonyIntakeLog(): TestimonyIntakeLog {
  const records: TestimonyIntakeRecordV1[] = [];
  return Object.freeze({
    hasCommitment(digest: string): boolean {
      return records.some((r) => r.publicAnchor.testimonyCommitmentDigest === digest);
    },
    append(record: TestimonyIntakeRecordV1): void {
      records.push(record);
    },
    list(): readonly TestimonyIntakeRecordV1[] {
      return Object.freeze([...records]);
    },
  });
}

function reject(code: TestimonyIntakeRejectCode, message: string): TestimonyIntakeOutcome {
  return Object.freeze({ ok: false as const, code, message });
}

export function submitTestimonyIntake(input: {
  readonly bundle: TestimonyIntakeBundleV1;
  readonly receivedAtUtc: string;
  readonly log: TestimonyIntakeLog;
  readonly env?: LiveCapabilityEnv;
}): TestimonyIntakeOutcome {
  try {
    assertTestimonyVaultDisabledForWave10();
    if (isLiveCapabilityActive(SKYREY_LIVE_CAPABILITY_IDS.testimonyVault, input.env ?? {})) {
      return reject('VAULT_POSTURE', 'skyrey-testimony-vault must not be active in Wave 10');
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'testimony vault posture check failed';
    return reject('VAULT_POSTURE', message);
  }

  const anchor = input.bundle.publicAnchor;
  if (!isWave10SimulationPartnerId(anchor.partnerId)) {
    return reject('UNKNOWN_PARTNER', 'partner is not registered for Wave 10 simulation intake');
  }

  try {
    validateTestimonyPublicAnchor(anchor);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'invalid public anchor';
    return reject('INVALID_PUBLIC_ANCHOR', message);
  }

  const envelope = input.bundle.partnerEnvelope;
  if (
    envelope.testimonyCommitmentDigest !== anchor.testimonyCommitmentDigest
    || envelope.partnerId !== anchor.partnerId
    || envelope.custodianSetId !== anchor.custodianSetId
    || envelope.custodianSetVersion !== anchor.custodianSetVersion
    || envelope.monthBucket !== anchor.monthBucket
  ) {
    return reject('INVALID_PUBLIC_ANCHOR', 'public anchor does not match partner envelope metadata');
  }

  if (input.log.hasCommitment(anchor.testimonyCommitmentDigest)) {
    return reject('DUPLICATE_COMMITMENT', 'testimony commitment already intake');
  }

  const record: TestimonyIntakeRecordV1 = Object.freeze({
    schema: 'cip.testimony.intake_record.v1',
    publicAnchor: anchor,
    testimonyId: input.bundle.partnerEnvelope.testimonyId,
    receivedAtUtc: input.receivedAtUtc,
    sequence: BigInt(input.log.list().length + 1),
  });
  input.log.append(record);
  return Object.freeze({
    ok: true as const,
    record,
    anchor: testimonyIntakeEvidenceAnchorPayload(anchor),
  });
}