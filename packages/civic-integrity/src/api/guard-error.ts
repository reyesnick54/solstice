/** Error raised by the I3 / I4 response and query guards on civic API surfaces. */
export type CivicApiGuardErrorCode = 'I4_FORBIDDEN_QUERY' | 'I3_LINKAGE_REFUSED';

export class CivicApiGuardError extends Error {
  readonly code: CivicApiGuardErrorCode;
  readonly httpStatus: number;

  constructor(input: { readonly code: CivicApiGuardErrorCode; readonly message: string; readonly httpStatus: number }) {
    super(input.message);
    this.name = 'CivicApiGuardError';
    this.code = input.code;
    this.httpStatus = input.httpStatus;
  }
}
