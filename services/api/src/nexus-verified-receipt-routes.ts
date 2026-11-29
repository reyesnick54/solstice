/**
 * NEXUS Verified Economic Receipt API — read-only verification; no ledger mutation.
 */

import { PlatformApiError } from './errors.ts';
import type { RouteDefinition, RouteHandler } from './http.ts';
import {
  NEXUS_VERIFIED_ECONOMIC_RECEIPT_CAPABILITY,
  ReceiptVerificationEngine,
  buildVerHumanRepresentation,
  exportVerMachineV1,
  runVerSandboxScenarios,
  buildVerFixtureReceipt,
  verFixtureCredential,
  verFixtureSigningSecret,
  VER_FIXTURE_NOW,
  discloseVerReceipt,
  type VerDisclosureProfile,
  type VerifiedEconomicReceipt,
} from '@solstice/sovereign-financial-fabric/nexus/verified-economic-receipt';

const simulationReceipts = new Map<string, VerifiedEconomicReceipt>();

function seedSimulationReceipts(): void {
  if (simulationReceipts.size > 0) {
    return;
  }
  const verified = buildVerFixtureReceipt('verified');
  simulationReceipts.set(verified.receiptId, verified);
}

const verifyReceiptHandler: RouteHandler = async (input) => {
  seedSimulationReceipts();
  const payload = input.body as { receiptId?: string; receipt?: VerifiedEconomicReceipt; offlineMode?: boolean };
  let receipt: VerifiedEconomicReceipt | undefined = payload.receipt;
  if (!receipt) {
    if (!payload.receiptId) {
      throw new PlatformApiError({
        code: 'VALIDATION_FAILED',
        message: 'receipt or receiptId is required',
        category: 'VALIDATION',
        retryable: false,
        httpStatus: 400,
      });
    }
    receipt = simulationReceipts.get(payload.receiptId);
  }
  if (!receipt) {
    return { status: 404, body: { valid: false, reasons: ['RECEIPT_NOT_FOUND'] } };
  }
  const result = ReceiptVerificationEngine.verify({
    receipt,
    credential: verFixtureCredential(),
    signingSecret: verFixtureSigningSecret(),
    nowUtc: VER_FIXTURE_NOW,
    offlineMode: payload.offlineMode === true,
    chainAvailable: payload.offlineMode === true ? false : true,
  });
  return {
    status: 200,
    body: {
      valid: result.valid,
      reasons: result.reasons,
      offlineScope: result.offlineScope,
      receiptId: receipt.receiptId,
    },
  };
};

const discloseReceiptHandler: RouteHandler = async (input) => {
  const payload = input.body as { profile?: VerDisclosureProfile; receiptId?: string };
  seedSimulationReceipts();
  if (!payload.receiptId) {
    throw new PlatformApiError({
      code: 'VALIDATION_FAILED',
      message: 'receiptId is required',
      category: 'VALIDATION',
      retryable: false,
      httpStatus: 400,
    });
  }
  const receipt = simulationReceipts.get(payload.receiptId);
  if (!receipt) {
    throw new PlatformApiError({
      code: 'NOT_FOUND',
      message: 'receipt not found',
      category: 'NOT_FOUND',
      retryable: false,
      httpStatus: 404,
    });
  }
  const profile = payload.profile ?? 'AUDITOR';
  const disclosed = discloseVerReceipt(profile, receipt, VER_FIXTURE_NOW);
  return { status: 200, body: disclosed };
};

const exportReceiptHandler: RouteHandler = async (input) => {
  seedSimulationReceipts();
  const receiptId = input.params.receiptId ?? '';
  if (!receiptId) {
    throw new PlatformApiError({
      code: 'VALIDATION_FAILED',
      message: 'receiptId is required',
      category: 'VALIDATION',
      retryable: false,
      httpStatus: 400,
    });
  }
  const receipt = simulationReceipts.get(receiptId);
  if (!receipt) {
    throw new PlatformApiError({
      code: 'NOT_FOUND',
      message: 'receipt not found',
      category: 'NOT_FOUND',
      retryable: false,
      httpStatus: 404,
    });
  }
  const machine = exportVerMachineV1(receipt);
  const verification = ReceiptVerificationEngine.verify({
    receipt,
    credential: verFixtureCredential(),
    signingSecret: verFixtureSigningSecret(),
    nowUtc: VER_FIXTURE_NOW,
  });
  const human = buildVerHumanRepresentation(
    receipt,
    verification.valid,
    verification.offlineScope === 'SIGNATURE_AND_COMMITMENTS_ONLY',
    VER_FIXTURE_NOW,
  );
  return { status: 200, body: { machine, human } };
};

export function createNexusVerifiedReceiptRoutes(): readonly RouteDefinition[] {
  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/nexus/receipts/capabilities',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: {
          capability: NEXUS_VERIFIED_ECONOMIC_RECEIPT_CAPABILITY,
          verificationReadOnly: true,
          postsJournal: false,
          issuesExecutionAuthority: false,
        },
      }),
    },
    {
      method: 'POST',
      path: '/api/v1/nexus/receipts/verify',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: verifyReceiptHandler,
    },
    {
      method: 'POST',
      path: '/api/v1/nexus/receipts/disclose',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: discloseReceiptHandler,
    },
    {
      method: 'GET',
      path: '/api/v1/nexus/receipts/:receiptId/export',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: exportReceiptHandler,
    },
    {
      method: 'GET',
      path: '/api/v1/nexus/receipts/sandbox',
      endpointClass: 'test',
      requiresIdempotency: false,
      handler: async () => ({
        status: 200,
        body: runVerSandboxScenarios(),
      }),
    },
  ]);
}