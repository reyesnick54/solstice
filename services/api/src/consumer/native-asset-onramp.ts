import { asUtcInstant, type UtcInstant } from '@solstice/domain';
import {
  createNativeOnRampOrchestrator,
  FUNDING_PATHS,
  FUNDING_LIFECYCLE_STATES,
  PURCHASE_USER_STATES,
  type NativeOnRampOrchestrator,
} from '@solstice/payments/prism-native-asset-onramp';
import { bffError, type BffErrorEnvelope } from './errors.ts';
import type { BffPrincipal } from './ports.ts';

export type NativeAssetOnRampBffPersistence = {
  load(customerId: string): Promise<OnRampPersistenceView | null>;
  save(customerId: string, view: OnRampPersistenceView): Promise<void>;
};

export type OnRampPersistenceView = {
  readonly snapshot: ReturnType<NativeOnRampOrchestrator['store']['snapshot']>;
};

export class NativeAssetOnRampBffSurface {
  private readonly orchByCustomer = new Map<string, NativeOnRampOrchestrator>();
  private readonly now: () => UtcInstant;
  private readonly persistence: NativeAssetOnRampBffPersistence | null;

  constructor(now: () => UtcInstant = () => asUtcInstant(new Date().toISOString()), persistence: NativeAssetOnRampBffPersistence | null = null) {
    this.now = now;
    this.persistence = persistence;
  }

  private async orchestratorFor(principal: BffPrincipal): Promise<NativeOnRampOrchestrator> {
    const cached = this.orchByCustomer.get(principal.customerId);
    if (cached) return cached;
    if (this.persistence) {
      const loaded = await this.persistence.load(principal.customerId);
      if (loaded) {
        const orch = createNativeOnRampOrchestrator();
        orch.store.restore(loaded.snapshot);
        this.orchByCustomer.set(principal.customerId, orch);
        return orch;
      }
    }
    const created = createNativeOnRampOrchestrator();
    this.orchByCustomer.set(principal.customerId, created);
    return created;
  }

  private async persist(principal: BffPrincipal, orch: NativeOnRampOrchestrator): Promise<void> {
    if (!this.persistence) return;
    await this.persistence.save(principal.customerId, { snapshot: orch.store.snapshot() });
  }

  async fundingOptions(principal: BffPrincipal, requestId: string): Promise<Record<string, unknown>> {
    return Object.freeze({
      requestId,
      environment: 'simulation',
      fundingPaths: FUNDING_PATHS,
      currencies: ['USD', 'EUR', 'GBP'],
      mintsNativeOnFunding: false,
    });
  }

  async requestFunding(
    principal: BffPrincipal,
    body: Record<string, unknown>,
    requestId: string,
  ): Promise<Record<string, unknown> | BffErrorEnvelope> {
    const orch = await this.orchestratorFor(principal);
    const path = typeof body.path === 'string' ? body.path : 'DOMESTIC_BANK_TRANSFER';
    const currency = typeof body.currency === 'string' ? body.currency : 'USD';
    const amountMinor = typeof body.amountMinor === 'string' ? BigInt(body.amountMinor) : 1_000n;
    const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey : `bff_fund_${requestId}`;
    const result = orch.requestFunding({
      customerId: principal.customerId,
      path: path as never,
      currency,
      amountMinor,
      idempotencyKey,
      now: this.now(),
    });
    if ('code' in result) return bffError(requestId, 'VALIDATION', result.code);
    await this.persist(principal, orch);
    return Object.freeze({ requestId, funding: result, states: FUNDING_LIFECYCLE_STATES });
  }

  async fundingInstructions(
    principal: BffPrincipal,
    fundingId: string,
    requestId: string,
  ): Promise<Record<string, unknown> | BffErrorEnvelope> {
    const orch = await this.orchestratorFor(principal);
    const advanced = orch.advanceFunding(fundingId, 'ISSUE_INSTRUCTIONS', this.now());
    if ('code' in advanced) return bffError(requestId, 'NOT_FOUND', advanced.code);
    await this.persist(principal, orch);
    return Object.freeze({ requestId, funding: advanced });
  }

  async confirmFunding(
    principal: BffPrincipal,
    fundingId: string,
    requestId: string,
  ): Promise<Record<string, unknown> | BffErrorEnvelope> {
    const orch = await this.orchestratorFor(principal);
    const events = ['DETECT_FUNDS', 'COMPLIANCE_CLEARED', 'FINALITY_CONFIRMED', 'CREDIT_FIAT'] as const;
    let current = orch.getFunding(fundingId);
    if (!current) return bffError(requestId, 'NOT_FOUND', 'FUNDING_NOT_FOUND');
    for (const event of events) {
      const row = orch.advanceFunding(fundingId, event, this.now());
      if ('code' in row) return bffError(requestId, 'DOMAIN', row.code);
      current = row;
    }
    await this.persist(principal, orch);
    const balance = orch.ledgerForCustomer(principal.customerId, current.currency).balance();
    return Object.freeze({ requestId, funding: current, fiatBalance: balance, mintsNative: false });
  }

  async createPurchase(
    principal: BffPrincipal,
    body: Record<string, unknown>,
    requestId: string,
  ): Promise<Record<string, unknown> | BffErrorEnvelope> {
    const orch = await this.orchestratorFor(principal);
    const result = orch.createPurchaseIntent({
      customerId: principal.customerId,
      fundingSource: (typeof body.fundingSource === 'string' ? body.fundingSource : 'FIAT_ACCOUNT_BALANCE') as never,
      currency: typeof body.currency === 'string' ? body.currency : 'USD',
      amountMinor: typeof body.amountMinor === 'string' ? BigInt(body.amountMinor) : 500n,
      targetNativeAsset: typeof body.targetNativeAsset === 'string' ? body.targetNativeAsset : 'SUNREY',
      walletRef: typeof body.walletRef === 'string' ? body.walletRef : `wallet_${principal.customerId}`,
      fundingId: typeof body.fundingId === 'string' ? body.fundingId : undefined,
      idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : `bff_pur_${requestId}`,
      now: this.now(),
    });
    if ('code' in result) return bffError(requestId, 'VALIDATION', result.code);
    await this.persist(principal, orch);
    return Object.freeze({ requestId, purchase: result, userStates: PURCHASE_USER_STATES });
  }

  async purchaseQuote(
    principal: BffPrincipal,
    purchaseId: string,
    requestId: string,
  ): Promise<Record<string, unknown> | BffErrorEnvelope> {
    const orch = await this.orchestratorFor(principal);
    const result = orch.requestPurchaseQuote(purchaseId, this.now());
    if ('code' in result) return bffError(requestId, 'NOT_FOUND', result.code);
    await this.persist(principal, orch);
    return Object.freeze({ requestId, purchase: result });
  }

  async confirmPurchase(
    principal: BffPrincipal,
    purchaseId: string,
    body: Record<string, unknown>,
    requestId: string,
  ): Promise<Record<string, unknown> | BffErrorEnvelope> {
    const orch = await this.orchestratorFor(principal);
    const quoted = orch.requestPurchaseQuote(purchaseId, this.now());
    if ('code' in quoted) return bffError(requestId, 'NOT_FOUND', quoted.code);
    const authorized = orch.authorizePurchase(purchaseId, {
      authorizationRef: typeof body.authorizationRef === 'string' ? body.authorizationRef : `auth_${requestId}`,
      authorizedAt: this.now(),
      expiresAt: asUtcInstant(new Date(Date.parse(this.now()) + 3_600_000).toISOString()),
      acceptReversalRisk: body.acceptReversalRisk === true,
    });
    if ('code' in authorized) return bffError(requestId, 'VALIDATION', authorized.code);
    const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey : `bff_confirm_${requestId}`;
    const settled = orch.confirmPurchase(purchaseId, this.now(), idempotencyKey);
    if ('code' in settled) return bffError(requestId, 'DOMAIN', settled.code);
    await this.persist(principal, orch);
    return Object.freeze({
      requestId,
      purchase: settled,
      receipt: Object.freeze({
        capsuleCommitmentId: settled.capsuleCommitmentId,
        atlasCertificateDigest: settled.atlasCertificateDigest,
        nativeDeliveredQuantity: settled.nativeDeliveredQuantity.toString(),
        mintsNative: false,
      }),
    });
  }

  async purchaseStatus(
    principal: BffPrincipal,
    purchaseId: string,
    requestId: string,
  ): Promise<Record<string, unknown> | BffErrorEnvelope> {
    const orch = await this.orchestratorFor(principal);
    const purchase = orch.getPurchase(purchaseId);
    if (!purchase) return bffError(requestId, 'NOT_FOUND', 'PURCHASE_NOT_FOUND');
    return Object.freeze({ requestId, purchase, deliveryStatus: purchase.userState });
  }
}

export const NATIVE_ASSET_ONRAMP_BFF_ROUTES = [
  'GET /api/v1/onramp/funding-options',
  'POST /api/v1/onramp/funding',
  'POST /api/v1/onramp/funding/{fundingId}/instructions',
  'POST /api/v1/onramp/funding/{fundingId}/confirm',
  'POST /api/v1/onramp/purchases',
  'POST /api/v1/onramp/purchases/{purchaseId}/quote',
  'POST /api/v1/onramp/purchases/{purchaseId}/confirm',
  'GET /api/v1/onramp/purchases/{purchaseId}',
] as const;