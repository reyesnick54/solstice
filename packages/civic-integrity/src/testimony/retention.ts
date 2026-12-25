import type { TestimonyLogEntry } from './log-entry.ts';
import type { TestimonyTransparencyLog } from './transparency-log.ts';

export type TestimonyRetentionAction =
  | 'WITHDRAWAL'
  | 'HOLD'
  | 'DESTRUCTION_ATTESTATION'
  | 'TOMBSTONE';

export function recordRetentionAction(
  log: TestimonyTransparencyLog,
  entry: TestimonyLogEntry,
): ReturnType<TestimonyTransparencyLog['append']> {
  return log.append(entry);
}

export function testimonyPackageWithdrawn(
  log: TestimonyTransparencyLog,
  input: Readonly<{
    readonly entryId: string;
    readonly recordedAtUtc: string;
    readonly partnerId: string;
    readonly commitmentDigest: string;
    readonly attestationDigest: string;
  }>,
): ReturnType<TestimonyTransparencyLog['append']> {
  return recordRetentionAction(
    log,
    Object.freeze({
      kind: 'WITHDRAWAL',
      ...input,
    }),
  );
}

export function testimonyPackageHeld(
  log: TestimonyTransparencyLog,
  input: Readonly<{
    readonly entryId: string;
    readonly recordedAtUtc: string;
    readonly partnerId: string;
    readonly commitmentDigest: string;
    readonly decisionCode: string;
  }>,
): ReturnType<TestimonyTransparencyLog['append']> {
  return recordRetentionAction(
    log,
    Object.freeze({
      kind: 'HOLD',
      ...input,
    }),
  );
}

export function testimonyDestructionAttested(
  log: TestimonyTransparencyLog,
  input: Readonly<{
    readonly entryId: string;
    readonly recordedAtUtc: string;
    readonly partnerId: string;
    readonly commitmentDigest: string;
    readonly attestationDigest: string;
  }>,
): ReturnType<TestimonyTransparencyLog['append']> {
  recordRetentionAction(
    log,
    Object.freeze({
      kind: 'DESTRUCTION_ATTESTATION',
      ...input,
    }),
  );
  return log.append(
    Object.freeze({
      kind: 'TOMBSTONE',
      entryId: `${input.entryId}-tombstone`,
      recordedAtUtc: input.recordedAtUtc,
      partnerId: input.partnerId,
      commitmentDigest: input.commitmentDigest,
      attestationDigest: input.attestationDigest,
    }),
  );
}