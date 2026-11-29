import { buildEconomicEvidenceCorrelationGraph } from './commitment.ts';
import { verFixtureEvidenceRefs } from './fixtures.ts';

export const VER_GOLDEN_CORRELATION_DOMAIN = 'SFF_CORRELATION_BUNDLE_V1' as const;

const goldenRefs = verFixtureEvidenceRefs({
  economicMessageRef: 'msg:golden-001',
  invoiceRef: 'inv:golden-001',
});

export const VER_GOLDEN_CORRELATION_COMMITMENT = buildEconomicEvidenceCorrelationGraph(goldenRefs);

export const VER_GOLDEN_VECTOR = Object.freeze({
  originalEconomicMessageRef: 'msg:golden-001',
  invoiceRef: 'inv:golden-001',
  amountMinor: '10000',
  assetId: 'USD',
  issuerIdentityRef: 'id:golden-issuer',
  correlationGraphCommitment: VER_GOLDEN_CORRELATION_COMMITMENT,
});