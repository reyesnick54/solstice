/**
 * SFF3-054 Consumer BFF dispatch — PRISM, NEXUS metadata, Helios product, capability catalog.
 */

import {
  buildProductCapabilityManifest,
  buildTransactionApprovalContract,
  FINANCIAL_STATUS_DEFINITIONS,
  FRONTEND_INTEGRATION_RULES,
} from '@solstice/sovereign-financial-fabric/product-apis';
import {
  buildIndependentlyVerifiedAuthorizationView,
  NEXUS_PRISM_INTEGRATION_POSTURE,
} from '@solstice/sovereign-financial-fabric/nexus/economic-messaging-payment-integration';
import { isBffError, statusForError, type BffErrorEnvelope } from './errors.ts';
import { createPrismOffRampBffSurface } from './prism-off-ramp-bff.ts';
import { createHeliosProductBffSurface } from './helios-product-bff.ts';
import type { BffPrincipal } from './ports.ts';

export const SFF3_PRODUCT_BFF_ROUTES = Object.freeze([
  'GET /api/v1/product/capabilities',
  'GET /api/v1/product/financial-statuses',
  'GET /api/v1/product/frontend-rules',
  'GET /api/v1/nexus/identity',
  'GET /api/v1/nexus/conversations/{conversationId}/sync-metadata',
  'POST /api/v1/nexus/payment-requests/preview-approval',
  'POST /api/v1/offramp/sales/quote',
  'POST /api/v1/offramp/sales/{saleId}/authorize',
  'GET /api/v1/offramp/sales/{saleId}',
  'GET /api/v1/offramp/fiat-proceeds',
  'POST /api/v1/offramp/withdrawals/quote',
  'POST /api/v1/offramp/withdrawals/{withdrawalId}/authorize',
  'GET /api/v1/offramp/withdrawals/{withdrawalId}',
  'GET /api/v1/helios/intelligence',
  'GET /api/v1/helios/mandates-summary',
] as const);

const offRamp = createPrismOffRampBffSurface();
const helios = createHeliosProductBffSurface();

type DispatchInput = {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
  readonly requestId: string;
};

function result(
  body: unknown,
  headers: Record<string, string>,
  status = 200,
): { status: number; body: unknown; headers: Record<string, string> } | BffResponseError {
  if (isBffError(body)) {
    return Object.freeze({ status: statusForError(body), body, headers });
  }
  return Object.freeze({ status, body, headers });
}

type BffResponseError = { status: number; body: BffErrorEnvelope; headers: Record<string, string> };

function bodyRecord(body: unknown): Record<string, unknown> {
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}

export function dispatchSff3Product(
  request: DispatchInput,
  principal: BffPrincipal,
  headers: Record<string, string>,
): ReturnType<typeof result> | null {
  const { method, path, body, requestId } = request;
  const now = new Date().toISOString();

  if (path === '/api/v1/product/capabilities' && method === 'GET') {
    return result(buildProductCapabilityManifest(now), headers);
  }
  if (path === '/api/v1/product/financial-statuses' && method === 'GET') {
    return result({ schema: 'sunrey.sff3.financial-statuses.v1', items: FINANCIAL_STATUS_DEFINITIONS }, headers);
  }
  if (path === '/api/v1/product/frontend-rules' && method === 'GET') {
    return result({ schema: 'sunrey.sff3.frontend-rules.v1', rules: FRONTEND_INTEGRATION_RULES }, headers);
  }
  if (path === '/api/v1/nexus/identity' && method === 'GET') {
    return result(
      {
        schema: 'sunrey.nexus.identity.v1',
        ownerRef: principal.customerId,
        communicationIdentityReady: principal.verification === 'VERIFIED',
        deviceKeysClientSide: true,
        plaintextOnBff: false,
      },
      headers,
    );
  }
  if (path.startsWith('/api/v1/nexus/conversations/') && path.endsWith('/sync-metadata') && method === 'GET') {
    const conversationId = path.slice('/api/v1/nexus/conversations/'.length, -'/sync-metadata'.length);
    return result(
      {
        schema: 'sunrey.nexus.conversation.sync-metadata.v1',
        conversationId,
        ciphertextRelayOnly: true,
        posture: NEXUS_PRISM_INTEGRATION_POSTURE,
      },
      headers,
    );
  }
  if (path === '/api/v1/nexus/payment-requests/preview-approval' && method === 'POST') {
    const rec = bodyRecord(body);
    const amountMinor = typeof rec.amountMinor === 'string' ? rec.amountMinor : '0';
    const currency = typeof rec.currency === 'string' ? rec.currency : 'USD';
    const view = buildIndependentlyVerifiedAuthorizationView({
      terms: Object.freeze({
        sourceAccountRef: typeof rec.fundingSourceRef === 'string' ? rec.fundingSourceRef : 'acct_unknown',
        beneficiaryRef: typeof rec.recipient === 'string' ? rec.recipient : 'ben_unknown',
        assetOrCurrency: currency,
        amountMinor,
        maximumFeesMinor: typeof rec.feesMinor === 'string' ? rec.feesMinor : '0',
        minimumAcceptableProceedsMinor: amountMinor,
        commercialPurpose: typeof rec.purpose === 'string' ? rec.purpose : 'consumer_payment',
        quoteConstraints: Object.freeze([]),
        deliveryConditions: Object.freeze([]),
        expiration: typeof rec.quoteExpiresAt === 'string' ? rec.quoteExpiresAt : '2099-01-01T00:00:00.000Z',
        termsCommitmentId: `bff:${requestId}`,
      }),
      requestingPartyRef: principal.customerId,
      receivingPartyRef: typeof rec.recipient === 'string' ? rec.recipient : 'ben_unknown',
      exchangeRate: null,
      materialRisks: Object.freeze(['SIMULATION_ONLY']),
      contractualConditions: Object.freeze([]),
    });
    const approval = buildTransactionApprovalContract({
      approvalId: `appr_${requestId}`,
      status: 'EXECUTABLE_QUOTATION',
      recipient: typeof rec.recipient === 'string' ? rec.recipient : 'ben_unknown',
      amountMinor,
      currency,
      feesMinor: typeof rec.feesMinor === 'string' ? rec.feesMinor : '0',
      fundingSourceRef: typeof rec.fundingSourceRef === 'string' ? rec.fundingSourceRef : 'acct_unknown',
      quoteExpiresAt: typeof rec.quoteExpiresAt === 'string' ? rec.quoteExpiresAt : '2099-01-01T00:00:00.000Z',
    });
    return result({ authorizationView: view, approvalContract: approval }, headers);
  }

  if (path === '/api/v1/offramp/sales/quote' && method === 'POST') {
    return result(offRamp.saleQuote(principal, bodyRecord(body), requestId), headers);
  }
  if (path.startsWith('/api/v1/offramp/sales/') && path.endsWith('/authorize') && method === 'POST') {
    const saleId = path.slice('/api/v1/offramp/sales/'.length, -'/authorize'.length);
    return result(offRamp.authorizeSale(principal, saleId, requestId), headers);
  }
  if (path.startsWith('/api/v1/offramp/sales/') && method === 'GET') {
    const saleId = path.slice('/api/v1/offramp/sales/'.length);
    if (!saleId.includes('/')) {
      return result(offRamp.saleStatus(principal, saleId, requestId), headers);
    }
  }
  if (path === '/api/v1/offramp/fiat-proceeds' && method === 'GET') {
    return result(offRamp.fiatProceeds(principal, requestId), headers);
  }
  if (path === '/api/v1/offramp/withdrawals/quote' && method === 'POST') {
    return result(offRamp.withdrawalQuote(principal, bodyRecord(body), requestId), headers);
  }
  if (path.startsWith('/api/v1/offramp/withdrawals/') && path.endsWith('/authorize') && method === 'POST') {
    const withdrawalId = path.slice('/api/v1/offramp/withdrawals/'.length, -'/authorize'.length);
    return result(offRamp.authorizeWithdrawal(principal, withdrawalId, requestId), headers);
  }
  if (path.startsWith('/api/v1/offramp/withdrawals/') && method === 'GET') {
    const withdrawalId = path.slice('/api/v1/offramp/withdrawals/'.length);
    if (!withdrawalId.includes('/')) {
      return result(offRamp.withdrawalStatus(principal, withdrawalId, requestId), headers);
    }
  }

  if (path === '/api/v1/helios/intelligence' && method === 'GET') {
    return result(helios.intelligence(principal, requestId), headers);
  }
  if (path === '/api/v1/helios/mandates-summary' && method === 'GET') {
    return result(helios.mandatesSummary(principal, requestId), headers);
  }

  return null;
}

export function isSff3ProductRoute(method: string, path: string): boolean {
  return SFF3_PRODUCT_BFF_ROUTES.some((route) => routeMatches(method, path, route));
}

function routeMatches(method: string, path: string, template: string): boolean {
  const [tm, tp] = template.split(' ');
  if (tm !== method) {
    return false;
  }
  const pattern = tp!
    .split('/')
    .map((seg) => (seg.startsWith('{') ? '[^/]+' : seg.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('/');
  return new RegExp(`^${pattern}$`).test(path);
}