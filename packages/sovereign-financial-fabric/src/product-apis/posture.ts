/** SFF3-054 product-facing API integration posture (simulation only). */

export const SFF3_054_REFERENCE = 'SFF3-054' as const;

export const SFF3_PRODUCT_API_CAPABILITY = Object.freeze({
  reference: SFF3_054_REFERENCE,
  schemaVersion: 'sunrey.sff3.product-apis.v1',
  productionActivated: false,
  liveConnectivityEnabled: false,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayFlipLiveFlags: false,
  webhookMayIssueExecutionAuthority: false,
  consumerBffMayStoreMessagePlaintext: false,
  frontendMayInventBalances: false,
});

export const FRONTEND_INTEGRATION_RULES = Object.freeze([
  'Do not calculate authoritative account balances on the client.',
  'Do not invent token prices; use server quotations and market boundaries.',
  'Do not infer financial completion from message delivery alone.',
  'Do not represent simulation fixtures as live financial activity.',
  'Do not display unavailable provider capabilities as active.',
  'Do not hold unrestricted institutional signing keys in frontend bundles.',
  'Do not bypass canonical Kernel authorization or ProposalGate.',
] as const);

export const ACCESSIBILITY_LOCALIZATION_NOTES = Object.freeze({
  schema: 'sunrey.sff3.frontend-integration.accessibility.v1',
  accessibility: Object.freeze([
    'Financial status labels must map to accessible text, not color alone.',
    'Approval screens must expose amount, currency, fees, and expiry in plain language.',
    'Disabled-capability explanations must be readable by assistive technology.',
  ]),
  localization: Object.freeze([
    'Amounts are integer minor units as strings; format with locale on the client.',
    'Currency codes are ISO 4217; do not infer symbol placement from code alone.',
    'UTC timestamps only; localize display in the client timezone.',
  ]),
});