export const CIVIC_ACCESS_SCOPES = [
  'CIVIC_PUBLIC_READ',
  'CIVIC_INSTITUTION_WRITE',
  'CIVIC_VERIFIER',
  'CIVIC_PAID_DATA',
] as const;

export type CivicAccessScope = (typeof CIVIC_ACCESS_SCOPES)[number];

export type CivicAccessClass = CivicAccessScope;

export type CivicApiAuthContext = Readonly<{
  readonly scopes: readonly CivicAccessScope[];
  readonly developerKeyHint: string | null;
}>;

export const CIVIC_PLATFORM_API_ERROR_CODES = [
  'ACCESS_DENIED',
  'LICENSE_REQUIRED',
  'PUBLICATION_DISABLED',
  'I4_FORBIDDEN_QUERY',
  'NOT_FOUND',
  'VALIDATION_FAILED',
] as const;

export type CivicPlatformApiErrorCode = (typeof CIVIC_PLATFORM_API_ERROR_CODES)[number];

export type CivicPlatformApiErrorBody = Readonly<{
  readonly schema: 'sunrey.civic.api_error.v1';
  readonly code: CivicPlatformApiErrorCode;
  readonly message: string;
  readonly retryable: boolean;
}>;

export class CivicPlatformApiError extends Error {
  readonly code: CivicPlatformApiErrorCode;
  readonly httpStatus: number;
  readonly retryable: boolean;

  constructor(input: { readonly code: CivicPlatformApiErrorCode; readonly message: string; readonly httpStatus: number; readonly retryable?: boolean }) {
    super(input.message);
    this.name = 'CivicPlatformApiError';
    this.code = input.code;
    this.httpStatus = input.httpStatus;
    this.retryable = input.retryable ?? false;
  }

  toBody(): CivicPlatformApiErrorBody {
    return Object.freeze({
      schema: 'sunrey.civic.api_error.v1',
      code: this.code,
      message: this.message,
      retryable: this.retryable,
    });
  }
}

const DEVELOPER_KEY_SCOPES: Readonly<Record<string, readonly CivicAccessScope[]>> = Object.freeze({
  'civic-public': ['CIVIC_PUBLIC_READ'],
  'civic-institution': ['CIVIC_PUBLIC_READ', 'CIVIC_INSTITUTION_WRITE'],
  'civic-verifier': ['CIVIC_PUBLIC_READ', 'CIVIC_VERIFIER'],
  'civic-paid': ['CIVIC_PUBLIC_READ', 'CIVIC_PAID_DATA'],
});

const DEFAULT_PUBLIC_SCOPES: readonly CivicAccessScope[] = Object.freeze(['CIVIC_PUBLIC_READ']);

export function authFromDeveloperKey(developerKey: string | undefined): CivicApiAuthContext {
  if (!developerKey || developerKey.length === 0) {
    return Object.freeze({ scopes: DEFAULT_PUBLIC_SCOPES, developerKeyHint: null });
  }
  const scopes = DEVELOPER_KEY_SCOPES[developerKey];
  if (!scopes) {
    return Object.freeze({ scopes: DEFAULT_PUBLIC_SCOPES, developerKeyHint: developerKey.slice(0, 8) });
  }
  return Object.freeze({ scopes, developerKeyHint: developerKey.slice(0, 8) });
}

export function assertAccess(auth: CivicApiAuthContext, required: CivicAccessScope): void {
  if (required === 'CIVIC_PAID_DATA' && !auth.scopes.includes('CIVIC_PAID_DATA')) {
    throw new CivicPlatformApiError({
      code: 'LICENSE_REQUIRED',
      message: 'paid civic data requires a licensed developer key',
      httpStatus: 403,
    });
  }
  if (!auth.scopes.includes(required) && required !== 'CIVIC_PUBLIC_READ') {
    throw new CivicPlatformApiError({
      code: 'ACCESS_DENIED',
      message: `missing scope ${required}`,
      httpStatus: 403,
    });
  }
}