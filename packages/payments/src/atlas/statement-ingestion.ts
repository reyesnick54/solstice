import type { UtcInstant } from '../../../domain/src/time.ts';

import type { InstitutionalFinancialMessage } from './canonical-message.ts';
import type { Iso20022MessageFamily } from './iso20022/families.ts';
import type { InstitutionMessageProfile } from './profiles/institution-profile.ts';
import { validationFailure } from './validation/rejection.ts';
import type { AtlasValidationFailure } from './validation/rejection.ts';

export type StatementIngestionRecord = {
  readonly statementKey: string;
  readonly institutionId: string;
  readonly accountId: string;
  readonly sequence: string | null;
  readonly sourceTimestamp: UtcInstant;
  readonly messageId: string;
  readonly isoFamily: Iso20022MessageFamily;
  readonly evidenceRef: string | null;
  readonly ingestedAt: UtcInstant;
};

export type StatementIngestionResult =
  | { readonly ok: true; readonly record: StatementIngestionRecord }
  | { readonly ok: false; readonly failures: readonly AtlasValidationFailure[] };

export type StatementOwnershipBinding = {
  readonly institutionId: string;
  readonly accountId: string;
  readonly sunreyCustomerId: string;
};

export class StatementIngestionEngine {
  private readonly seenKeys = new Set<string>();
  private readonly lastSequence = new Map<string, string>();
  private readonly ownership: readonly StatementOwnershipBinding[];
  private readonly authenticateInstitution: (institutionId: string) => boolean;

  constructor(
    ownership: readonly StatementOwnershipBinding[],
    authenticateInstitution: (institutionId: string) => boolean,
  ) {
    this.ownership = ownership;
    this.authenticateInstitution = authenticateInstitution;
  }

  ingest(input: {
    readonly message: InstitutionalFinancialMessage;
    readonly profile: InstitutionMessageProfile;
    readonly isoFamily: Iso20022MessageFamily;
    readonly accountId: string;
    readonly sequence: string | null;
    readonly sourceTimestamp: UtcInstant;
    readonly ingestedAt: UtcInstant;
    readonly evidenceRef: string | null;
  }): StatementIngestionResult {
    if (!this.authenticateInstitution(input.profile.institutionId)) {
      return {
        ok: false,
        failures: [validationFailure('UNAUTHORIZED_PARTICIPANT', 'institution authentication failed', 'institutionId')],
      };
    }
    const owns = this.ownership.some(
      (row) => row.institutionId === input.profile.institutionId && row.accountId === input.accountId,
    );
    if (!owns) {
      return {
        ok: false,
        failures: [validationFailure('ACCOUNT_OWNERSHIP_MISMATCH', 'account is not bound to institution', 'accountId')],
      };
    }

    const statementKey = `${input.profile.institutionId}|${input.accountId}|${input.message.messageId}`;
    if (this.seenKeys.has(statementKey)) {
      return {
        ok: false,
        failures: [validationFailure('STATEMENT_DUPLICATE', 'duplicate statement message', 'messageId')],
      };
    }

    const seqKey = `${input.profile.institutionId}|${input.accountId}`;
    if (input.sequence) {
      const prev = this.lastSequence.get(seqKey);
      if (prev && input.sequence !== prev && !isNextSequence(prev, input.sequence)) {
        return {
          ok: false,
          failures: [validationFailure('STATEMENT_SEQUENCE_GAP', `expected sequence after ${prev}`, 'sequence')],
        };
      }
      this.lastSequence.set(seqKey, input.sequence);
    }

    this.seenKeys.add(statementKey);
    const record: StatementIngestionRecord = Object.freeze({
      statementKey,
      institutionId: input.profile.institutionId,
      accountId: input.accountId,
      sequence: input.sequence,
      sourceTimestamp: input.sourceTimestamp,
      messageId: input.message.messageId,
      isoFamily: input.isoFamily,
      evidenceRef: input.evidenceRef,
      ingestedAt: input.ingestedAt,
    });
    return { ok: true, record };
  }
}

function isNextSequence(previous: string, next: string): boolean {
  const prevNum = Number(previous);
  const nextNum = Number(next);
  if (Number.isFinite(prevNum) && Number.isFinite(nextNum)) {
    return nextNum === prevNum + 1;
  }
  return next > previous;
}