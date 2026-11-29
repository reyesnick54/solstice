/**
 * NEXUS Verified Economic Receipt API — read-only verification; no ledger mutation.
 */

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

export function createNexusVerifiedReceiptRoutes(): readonly import('./http.ts').RouteDefinition[] {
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
      handler: async ({ body }) => {
        seedSimulationReceipts();
        const payload = body as { receiptId?: string; receipt?: VerifiedEconomicReceipt; offlineMode?: boolean };
        const receipt =
          payload.receipt ??
          (payload.receiptId ? simulationReceipts.get(payload.receiptId) : buildVerFixtureReceipt('verified'));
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
      },
    },
    {
      method: 'POST',
      path: '/api/v1/nexus/receipts/disclose',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ body }) => {
        const payload = body as { profile?: VerDisclosureProfile; receiptId?: string };
        seedSimulationReceipts();
        const receipt = simulationReceipts.get(payload.receiptId ?? '') ?? buildVerFixtureReceipt('verified');
        const profile = payload.profile ?? 'AUDITOR';
        const disclosed = discloseVerReceipt(profile, receipt, VER_FIXTURE_NOW);
        return { status: 200, body: disclosed };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/nexus/receipts/:receiptId/export',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ params }) => {
        seedSimulationReceipts();
        const receipt = simulationReceipts.get(params.receiptId ?? '') ?? buildVerFixtureReceipt('verified');
        const machine = exportVerMachineV1(receipt);
        const human = buildVerHumanRepresentation(receipt, true, false, VER_FIXTURE_NOW);
        return { status: 200, body: { machine, human } };
      },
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