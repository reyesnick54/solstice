/**
 * ReyBeam scoped receipt dimensions — independent evidence scopes with distinct
 * authorized issuer roles. Wave 0 contracts only; no transport or money movement.
 */

export const RECEIPT_SCOPES = [
  'LOCAL_QUEUED',
  'RELAY_STORED',
  'CLOUD_STORED',
  'RECIPIENT_STORED',
  'READ_OR_HUMAN_ACK',
  'PAYMENT_ACCEPTED',
  'SETTLED',
] as const;

export type ReceiptScope = (typeof RECEIPT_SCOPES)[number];

export const RECEIPT_ISSUER_KINDS = ['TRANSPORT', 'RECIPIENT', 'FINANCIAL'] as const;

export type ReceiptIssuerKind = (typeof RECEIPT_ISSUER_KINDS)[number];

export const FINANCIAL_RECEIPT_SCOPES = ['PAYMENT_ACCEPTED', 'SETTLED'] as const satisfies readonly ReceiptScope[];

export const TRANSPORT_RECEIPT_SCOPES = [
  'LOCAL_QUEUED',
  'RELAY_STORED',
  'CLOUD_STORED',
] as const satisfies readonly ReceiptScope[];

const AUTHORIZED_ISSUERS_BY_SCOPE: Record<ReceiptScope, readonly ReceiptIssuerKind[]> = {
  LOCAL_QUEUED: ['TRANSPORT'],
  RELAY_STORED: ['TRANSPORT'],
  CLOUD_STORED: ['TRANSPORT'],
  RECIPIENT_STORED: ['RECIPIENT'],
  READ_OR_HUMAN_ACK: ['RECIPIENT'],
  PAYMENT_ACCEPTED: ['FINANCIAL'],
  SETTLED: ['FINANCIAL'],
};

export function isReceiptScope(value: string): value is ReceiptScope {
  return (RECEIPT_SCOPES as readonly string[]).includes(value);
}

export function isReceiptIssuerKind(value: string): value is ReceiptIssuerKind {
  return (RECEIPT_ISSUER_KINDS as readonly string[]).includes(value);
}

export function authorizedIssuerKindsForScope(scope: ReceiptScope): readonly ReceiptIssuerKind[] {
  return AUTHORIZED_ISSUERS_BY_SCOPE[scope];
}

export function isIssuerAuthorizedForScope(
  issuerKind: ReceiptIssuerKind,
  scope: ReceiptScope,
): boolean {
  return AUTHORIZED_ISSUERS_BY_SCOPE[scope].includes(issuerKind);
}

export function isFinancialReceiptScope(scope: ReceiptScope): boolean {
  return scope === 'PAYMENT_ACCEPTED' || scope === 'SETTLED';
}

const FINANCIAL_SCOPE_RANK: Record<(typeof FINANCIAL_RECEIPT_SCOPES)[number], number> = {
  PAYMENT_ACCEPTED: 1,
  SETTLED: 2,
};

/** Higher ranks represent stronger financial outcomes within the financial dimension. */
export function financialScopeRank(scope: ReceiptScope): number | null {
  if (scope === 'PAYMENT_ACCEPTED' || scope === 'SETTLED') {
    return FINANCIAL_SCOPE_RANK[scope];
  }
  return null;
}

export function strongestFinancialScope(
  scopes: readonly ReceiptScope[],
): (typeof FINANCIAL_RECEIPT_SCOPES)[number] | null {
  let best: (typeof FINANCIAL_RECEIPT_SCOPES)[number] | null = null;
  let rank = 0;
  for (const scope of scopes) {
    const next = financialScopeRank(scope);
    if (next !== null && next > rank) {
      rank = next;
      best = scope === 'SETTLED' ? 'SETTLED' : 'PAYMENT_ACCEPTED';
    }
  }
  return best;
}