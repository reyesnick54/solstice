export const ISO20022_MESSAGE_FAMILIES = [
  'pain.001',
  'pain.002',
  'pacs.008',
  'pacs.009',
  'pacs.002',
  'pacs.004',
  'camt.052',
  'camt.053',
  'camt.054',
] as const;

export type Iso20022MessageFamily = (typeof ISO20022_MESSAGE_FAMILIES)[number];

export const ISO20022_FAMILY_USAGE: Readonly<
  Record<Iso20022MessageFamily, { readonly purpose: string; readonly direction: 'INBOUND' | 'OUTBOUND' | 'BIDIRECTIONAL' }>
> = Object.freeze({
  'pain.001': {
    purpose: 'Customer Credit Transfer Initiation from initiating party to bank',
    direction: 'OUTBOUND',
  },
  'pain.002': {
    purpose: 'Customer Payment Status Report in response to pain.001',
    direction: 'INBOUND',
  },
  'pacs.008': {
    purpose: 'FI-to-FI Customer Credit Transfer',
    direction: 'BIDIRECTIONAL',
  },
  'pacs.009': {
    purpose: 'Financial Institution Credit Transfer',
    direction: 'BIDIRECTIONAL',
  },
  'pacs.002': {
    purpose: 'FI-to-FI Payment Status Report',
    direction: 'INBOUND',
  },
  'pacs.004': {
    purpose: 'Payment Return',
    direction: 'INBOUND',
  },
  'camt.052': {
    purpose: 'Bank-to-Customer Intraday Account Report',
    direction: 'INBOUND',
  },
  'camt.053': {
    purpose: 'Bank-to-Customer Account Statement',
    direction: 'INBOUND',
  },
  'camt.054': {
    purpose: 'Bank-to-Customer Debit/Credit Notification',
    direction: 'INBOUND',
  },
});