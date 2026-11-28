import { commitCanonical } from '../../hash.ts';
import { scopedSubjectCommitment } from '../../hash.ts';

import { ATLAS_ACCOUNT_STATE_DOMAIN } from './constants.ts';
import type { CommittedInstitutionalAccountState, InstitutionalAccountStateInput } from './types.ts';

function breakdownCommitment(breakdown: Readonly<Record<string, bigint>>): string {
  const sortedKeys = Object.keys(breakdown).sort();
  const rows = sortedKeys.map((key) => `${key}:${breakdown[key]!.toString()}`);
  return commitCanonical({ domain: `${ATLAS_ACCOUNT_STATE_DOMAIN}.breakdown`, rows });
}

export function accountScopeRefCommitment(accountScopeRef: string, institutionId: string): string {
  return scopedSubjectCommitment({
    kind: 'LEGAL_ENTITY_REFERENCE',
    rawSubjectId: accountScopeRef,
    recipientContext: institutionId,
    purpose: 'ATLAS_STATE_SNAPSHOT',
    jurisdictionCell: 'simulation',
    keyVersion: 1,
  });
}

export function commitInstitutionalAccountState(
  institutionId: string,
  input: InstitutionalAccountStateInput,
): string {
  if (input.totalMinor < 0n) {
    throw new TypeError('totalMinor must be non-negative');
  }
  for (const value of Object.values(input.classBreakdownMinor)) {
    if (value < 0n) {
      throw new TypeError('class breakdown must be non-negative');
    }
  }
  return commitCanonical({
    domain: ATLAS_ACCOUNT_STATE_DOMAIN,
    institutionId,
    accountScopeRef: accountScopeRefCommitment(input.accountScopeRef, institutionId),
    currencyCode: input.currencyCode,
    totalMinorCommitment: commitCanonical({
      domain: `${ATLAS_ACCOUNT_STATE_DOMAIN}.total`,
      valueMinor: input.totalMinor.toString(),
    }),
    classBreakdownCommitment: breakdownCommitment(input.classBreakdownMinor),
  });
}

export function buildCommittedAccountStates(
  institutionId: string,
  accounts: readonly InstitutionalAccountStateInput[],
): CommittedInstitutionalAccountState[] {
  const sorted = [...accounts].sort((left, right) =>
    accountScopeRefCommitment(left.accountScopeRef, institutionId).localeCompare(
      accountScopeRefCommitment(right.accountScopeRef, institutionId),
    ),
  );
  return sorted.map((account, index) =>
    Object.freeze({
      ordinal: index,
      accountStateCommitment: commitInstitutionalAccountState(institutionId, account),
    }),
  );
}