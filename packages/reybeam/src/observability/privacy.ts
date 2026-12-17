/** Telemetry keys that must never appear in ReyBeam metrics, traces, or structured logs. */
export const REYBEAM_FORBIDDEN_TELEMETRY_KEYS = [
  'memo',
  'messageBody',
  'message_body',
  'plaintext',
  'ciphertext',
  'sealed_payload',
  'sealedPayload',
  'payload',
  'privateKey',
  'private_key',
  'apiToken',
  'authorization',
  'transfer_minor_units',
  'amountMinorUnits',
  'recipient_ref',
  'sender_account_id',
  'recipient_account_id',
  'accountNumber',
  'iban',
  'pan',
  'cardNumber',
  'ssn',
  'hin',
  'healthData',
] as const;

export const REYBEAM_HIGH_CARDINALITY_LABELS = [
  'customerId',
  'accountId',
  'intentId',
  'journalId',
  'evidenceRecordId',
  'object_key',
  'envelope_digest',
  'idempotencyKey',
] as const;

const FORBIDDEN_KEY_SET = new Set<string>(REYBEAM_FORBIDDEN_TELEMETRY_KEYS);
const HIGH_CARDINALITY_SET = new Set<string>(REYBEAM_HIGH_CARDINALITY_LABELS);

const FORBIDDEN_VALUE_PATTERNS = [
  /BEGIN [A-Z ]*PRIVATE KEY/i,
  /bearer [a-z0-9._~+/=-]+/i,
  /sk_live_/i,
] as const;

export function assertSafeReyBeamTelemetryRecord(
  record: Record<string, unknown>,
  surface: 'metrics' | 'traces' | 'logs',
): void {
  walk(record, surface, '');
}

function walk(value: unknown, surface: string, path: string): void {
  if (value === null || value === undefined) {
    return;
  }
  if (typeof value === 'string') {
    for (const pattern of FORBIDDEN_VALUE_PATTERNS) {
      if (pattern.test(value)) {
        throw new Error(`${surface} contains forbidden secret material at ${path || 'root'}`);
      }
    }
    return;
  }
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, surface, `${path}[${index}]`));
    return;
  }
  if (typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (FORBIDDEN_KEY_SET.has(key)) {
        throw new Error(`${surface} field ${key} is forbidden`);
      }
      walk(child, surface, path ? `${path}.${key}` : key);
    }
  }
}

export function lowCardinalityReyBeamLabels(labels: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(labels)) {
    if (FORBIDDEN_KEY_SET.has(key) || HIGH_CARDINALITY_SET.has(key)) {
      throw new Error(`metrics label ${key} is forbidden for ReyBeam observability`);
    }
    if (value.length > 64) {
      throw new Error(`metrics label ${key} exceeds low-cardinality bound`);
    }
    out[key] = value;
  }
  return out;
}

export function logBlobContainsForbiddenTokens(blob: string, forbidden: readonly string[]): boolean {
  const normalized = blob.toLowerCase();
  return forbidden.some((token) => token.length > 0 && normalized.includes(token.toLowerCase()));
}