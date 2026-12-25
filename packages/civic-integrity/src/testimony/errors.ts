import { err, ok, type Result } from '@solstice/domain';

export type TestimonyVaultErrorCode =
  | 'CAPABILITY_DISABLED'
  | 'INVALID_INPUT'
  | 'NOT_FOUND'
  | 'CONFLICT';

export type TestimonyVaultError = Readonly<{
  readonly code: TestimonyVaultErrorCode;
  readonly message: string;
}>;

export function testimonyErr(code: TestimonyVaultErrorCode, message: string): Result<never, TestimonyVaultError> {
  return err(Object.freeze({ code, message }));
}

export function testimonyOk<T>(value: T): Result<T, TestimonyVaultError> {
  return ok(value);
}