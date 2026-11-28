export const ATLAS_VALIDATION_CODES = [
  'INVALID_CURRENCY',
  'INVALID_AMOUNT',
  'MISSING_MANDATORY_FIELD',
  'DUPLICATE_MESSAGE_ID',
  'UNSUPPORTED_VERSION',
  'INCONSISTENT_TRANSACTION_REF',
  'UNAUTHORIZED_PARTICIPANT',
  'INVALID_XML',
  'MALFORMED_MESSAGE',
  'PROFILE_VIOLATION',
  'STATEMENT_DUPLICATE',
  'STATEMENT_SEQUENCE_GAP',
  'ACCOUNT_OWNERSHIP_MISMATCH',
] as const;

export type AtlasValidationCode = (typeof ATLAS_VALIDATION_CODES)[number];

export type AtlasValidationFailure = {
  readonly code: AtlasValidationCode;
  readonly message: string;
  readonly field: string | null;
};

export function validationFailure(
  code: AtlasValidationCode,
  message: string,
  field: string | null = null,
): AtlasValidationFailure {
  return Object.freeze({ code, message, field });
}