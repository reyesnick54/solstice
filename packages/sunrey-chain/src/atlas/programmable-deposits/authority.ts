import type { Clock } from '../../../../config/src/clock.ts';
import { err, isOk, ok, type Result } from '../../../../domain/src/result.ts';
import type { AuthorityIssuer, ExecutionAuthority, VerifiedExecutionAuthority } from '../../../../permissions/src/execution-authority.ts';
import { PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS } from './constants.ts';

export type ProgrammableDepositAuthorityScope = {
  readonly actionType: (typeof PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS)[keyof typeof PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS];
  readonly accountId: string;
  readonly intentId: string;
};

export function verifyProgrammableDepositAuthority(input: {
  readonly authority: ExecutionAuthority | null | undefined;
  readonly issuer: AuthorityIssuer;
  readonly clock: Clock;
  readonly scope: ProgrammableDepositAuthorityScope;
}): Result<VerifiedExecutionAuthority, { readonly code: 'PDC_EXECUTION_AUTHORITY_MISSING' | 'PDC_EXECUTION_AUTHORITY_INVALID'; readonly message: string }> {
  if (!input.authority) {
    return err({
      code: 'PDC_EXECUTION_AUTHORITY_MISSING',
      message: 'bank-authorized claim mutation requires verified Execution Authority',
    });
  }
  const verified = input.issuer.verify(
    input.authority,
    {
      actionType: input.scope.actionType,
      accountId: input.scope.accountId,
      intentId: input.scope.intentId,
    },
    input.clock,
  );
  if (!isOk(verified)) {
    return err({
      code: 'PDC_EXECUTION_AUTHORITY_INVALID',
      message: verified.error.message,
    });
  }
  return ok(verified.value);
}