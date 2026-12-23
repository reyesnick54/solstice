export const CIP_REBUTTAL_REASON_CODES = Object.freeze([
  'FACTUALLY_INCORRECT',
  'MISSING_CONTEXT',
  'SUPERSEDED_BY_LATER_SOURCE',
  'OUT_OF_SCOPE',
  'OTHER',
] as const);

export type CivicRebuttalReasonCode = (typeof CIP_REBUTTAL_REASON_CODES)[number];

export function isCivicRebuttalReasonCode(value: string): value is CivicRebuttalReasonCode {
  return (CIP_REBUTTAL_REASON_CODES as readonly string[]).includes(value);
}

export function encodeStructuredRebuttalStatement(input: {
  readonly reasonCode: CivicRebuttalReasonCode;
  readonly statement: string;
}): Uint8Array {
  const payload = JSON.stringify({
    reasonCode: input.reasonCode,
    statement: input.statement,
  });
  return new TextEncoder().encode(payload);
}