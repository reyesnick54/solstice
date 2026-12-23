export type CivicApiErrorCode = 'NOT_FOUND' | 'VALIDATION_FAILED';

export type CivicApiErrorBody = Readonly<{
  readonly error: CivicApiErrorCode;
  readonly message: string;
}>;

export type CivicApiResult<T> =
  | Readonly<{ readonly ok: true; readonly status: number; readonly body: T }>
  | Readonly<{ readonly ok: false; readonly status: number; readonly body: CivicApiErrorBody }>;