/** Maximum UTF-8 bytes for a structured rebuttal or challenge statement field. */
export const CIP_API_MAX_STATEMENT_UTF8_BYTES = 16_384 as const;

/** Maximum UTF-8 bytes for an uploaded document stored by digest in the Evidence Vault. */
export const CIP_API_MAX_UPLOAD_UTF8_BYTES = 512_000 as const;

/** Per-subject-representative rebuttals per claim per rolling hour (simulation/testnet API). */
export const CIP_API_REBUTTAL_RATE_PER_HOUR = 8 as const;

/** Per-developer challenges per claim per rolling hour. */
export const CIP_API_CHALLENGE_RATE_PER_HOUR = 4 as const;