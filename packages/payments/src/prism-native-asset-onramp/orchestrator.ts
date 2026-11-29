import { randomUUID } from 'node:crypto';

import { asUtcInstant, type UtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import { evaluateExternalFundingAdmission } from '../prism/external-funding.ts';
import { createPrismUniversalRailRuntime, eligibilityForRail } from '../prism-universal-rail/orchestrator.ts';
import { buildOnRampEconomicSettlementCapsule } from './capsule.ts';
import { bindOnRampToAtlasReconciliation } from './atlas.ts';
import {
  assertNativeTargetOnly,
  evaluatePurchaseEligibility,
  fundingPathReversible,
} from './eligibility.ts';
import type { OnRampExchangePort } from './exchange-port.ts';
import { createSimulatedOnRampExchangePort } from './exchange-port.ts';
import type { OnRampFiatLedgerPort } from './ledger-port.ts';
import { createSimulationOnRampFiatLedger } from './ledger-port.ts';
import { OnRampMemoryStore } from './store.ts';
import type {
  FundingInstruction,
  FundingPath,
  NativeAssetPurchaseIntent,
  PurchaseUserState,
} from './types.ts';

export type NativeOnRampOrchestrator = {
  readonly store: OnRampMemoryStore;
  readonly ledgerForCustomer: (customerId: string, currency: string) => OnRampFiatLedgerPort;
  requestFunding(input: FundingRequestInput): FundingInstruction | { readonly code: string };
  advanceFunding(fundingId: string, event: FundingAdvanceEvent, now: UtcInstant): FundingInstruction | { readonly code: string };
  createPurchaseIntent(input: PurchaseIntentInput): NativeAssetPurchaseIntent | { readonly code: string };
  requestPurchaseQuote(purchaseId: string, now: UtcInstant): NativeAssetPurchaseIntent | { readonly code: string };
  authorizePurchase(purchaseId: string, input: AuthorizePurchaseInput): NativeAssetPurchaseIntent | { readonly code: string };
  confirmPurchase(purchaseId: string, now: UtcInstant, idempotencyKey: string): NativeAssetPurchaseIntent | { readonly code: string };
  getPurchase(purchaseId: string): NativeAssetPurchaseIntent | null;
  getFunding(fundingId: string): FundingInstruction | null;
  exchange: OnRampExchangePort;
};

export type FundingRequestInput = {
  readonly customerId: string;
  readonly path: FundingPath;
  readonly currency: string;
  readonly amountMinor: bigint;
  readonly idempotencyKey: string;
  readonly now: UtcInstant;
  readonly providerRef?: string;
};

export type FundingAdvanceEvent =
  | 'ISSUE_INSTRUCTIONS'
  | 'DETECT_FUNDS'
  | 'COMPLIANCE_CLEARED'
  | 'FINALITY_CONFIRMED'
  | 'CREDIT_FIAT'
  | 'REJECT'
  | 'DISPUTE'
  | 'PROVIDER_REVERSAL';

export type PurchaseIntentInput = {
  readonly customerId: string;
  readonly fundingSource: FundingPath;
  readonly currency: string;
  readonly amountMinor: bigint;
  readonly targetNativeAsset: string;
  readonly walletRef: string;
  readonly idempotencyKey: string;
  readonly now: UtcInstant;
  readonly fundingId?: string;
  readonly minimumNativeQuantity?: bigint;
};

export type AuthorizePurchaseInput = {
  readonly authorizationRef: string;
  readonly authorizedAt: UtcInstant;
  readonly expiresAt: UtcInstant;
  readonly acceptReversalRisk?: boolean;
};

const railForPath = (path: FundingPath): string => {
  switch (path) {
    case 'DOMESTIC_BANK_TRANSFER':
      return 'prism-sim-us-domestic-ach';
    case 'INTERNATIONAL_BANK_TRANSFER':
      return 'prism-sim-eu-international';
    case 'CARD_FUNDING':
      return 'prism-sim-card-funding';
    case 'EXTERNAL_STABLECOIN_SETTLEMENT':
      return 'prism-sim-stablecoin-fiat-bridge';
    case 'REGULATED_PAYMENT_PROVIDER':
      return 'prism-sim-fx';
    default:
      return 'prism-sim-us-domestic-ach';
  }
};

function money(currency: string, minor: bigint) {
  return Money.fromMinorUnits(minor, currency);
}

export function createNativeOnRampOrchestrator(options?: {
  readonly exchange?: OnRampExchangePort;
}): NativeOnRampOrchestrator {
  const store = new OnRampMemoryStore();
  const ledgers = new Map<string, OnRampFiatLedgerPort>();
  const prismRail = createPrismUniversalRailRuntime();
  const exchange = options?.exchange ?? createSimulatedOnRampExchangePort();

  const ledgerForCustomer = (customerId: string, currency: string): OnRampFiatLedgerPort => {
    const key = `${customerId}:${currency}`;
    let row = ledgers.get(key);
    if (!row) {
      row = createSimulationOnRampFiatLedger(`acct_${customerId}_${currency}`, currency);
      ledgers.set(key, row);
    }
    return row;
  };

  const saveFunding = (row: FundingInstruction) => {
    store.fundings.set(row.fundingId, row);
    return row;
  };

  const savePurchase = (row: NativeAssetPurchaseIntent) => {
    store.purchases.set(row.purchaseId, row);
    return row;
  };

  return {
    store,
    ledgerForCustomer,
    exchange,
    requestFunding(input) {
      if (store.processedFundingKeys.has(input.idempotencyKey)) {
        const existing = [...store.fundings.values()].find((f) => f.idempotencyKey === input.idempotencyKey);
        if (existing) return existing;
        return Object.freeze({ code: 'DUPLICATE_FUNDING' });
      }
      if (input.path !== 'FIAT_ACCOUNT_BALANCE') {
        const railId = railForPath(input.path);
        const fundingMethod =
          input.path === 'CARD_FUNDING'
            ? 'CARD'
            : input.path === 'EXTERNAL_STABLECOIN_SETTLEMENT'
              ? 'STABLECOIN_PROVIDER'
              : 'BANK_ACCOUNT';
        const jurisdiction =
          input.path === 'INTERNATIONAL_BANK_TRANSFER' && input.currency === 'EUR'
            ? 'DE'
            : 'US';
        const eligibility = eligibilityForRail(railId, {
          institutionId: 'inst_sim',
          jurisdiction,
          currency: input.currency,
          customerEligible: true,
          purpose: 'NATIVE_ASSET_FUNDING',
          providerAvailable: true,
          regulatoryCapabilityOk: true,
          liquidityOk: true,
          riskOk: true,
          amount: money(input.currency, input.amountMinor),
          fundingMethod,
        }, prismRail);
        if (!eligibility.eligible) {
          return Object.freeze({ code: 'FUNDING_PATH_UNAVAILABLE' });
        }
      }
      const fundingId = `fund_${randomUUID().replace(/-/g, '')}`;
      const reversible = fundingPathReversible(input.path);
      const row: FundingInstruction = Object.freeze({
        fundingId,
        customerId: input.customerId,
        path: input.path,
        currency: input.currency,
        amount: money(input.currency, input.amountMinor),
        providerRef: input.providerRef ?? railForPath(input.path),
        instructions:
          input.path === 'FIAT_ACCOUNT_BALANCE'
            ? Object.freeze({ kind: 'INTERNAL_BALANCE' })
            : Object.freeze({ kind: 'SIMULATED_PROVIDER', railId: railForPath(input.path) }),
        reversible,
        createdAt: input.now,
        state: 'FUNDING_REQUESTED',
        providerConfirmationId: null,
        creditedJournalRef: null,
        idempotencyKey: input.idempotencyKey,
      });
      store.processedFundingKeys.add(input.idempotencyKey);
      return saveFunding(row);
    },

    advanceFunding(fundingId, event, now) {
      const current = store.fundings.get(fundingId);
      if (!current) return Object.freeze({ code: 'FUNDING_NOT_FOUND' });

      const transition = (state: FundingInstruction['state'], patch: Partial<FundingInstruction> = {}): FundingInstruction =>
        saveFunding(Object.freeze({ ...current, ...patch, state, ...(patch as FundingInstruction) }));

      switch (event) {
        case 'ISSUE_INSTRUCTIONS':
          return transition('FUNDING_INSTRUCTIONS_ISSUED');
        case 'DETECT_FUNDS':
          return transition('FUNDS_DETECTED');
        case 'COMPLIANCE_CLEARED':
          return transition('COMPLIANCE_PENDING');
        case 'FINALITY_CONFIRMED':
          return transition('FUNDING_FINALITY_PENDING');
        case 'CREDIT_FIAT': {
          if (current.path === 'EXTERNAL_STABLECOIN_SETTLEMENT') {
            const admission = evaluateExternalFundingAdmission({
              nowUtc: now,
              issuerIdentity: 'circle',
              externalNetwork: 'ethereum-simulation',
              contractIdentifier: '0xsim_usdc',
              providerIdentity: 'prism-settlement-sim',
              providerAuthenticated: true,
              complianceVerified: true,
              externalFinalityConfirmed: true,
              fiatConversionOrSettlementObligationConfirmed: true,
              confirmationId: `conf_${fundingId}`,
              evidenceExpiresAtUtc: asUtcInstant('2099-01-01T00:00:00.000Z'),
            });
            if (!admission.eligibleFiatFunding) {
              return Object.freeze({ code: admission.code });
            }
          }
          const ledger = ledgerForCustomer(current.customerId, current.currency);
          const fee = money(current.currency, current.amount.minorUnits / 100n);
          const restricted = current.reversible ? money(current.currency, current.amount.minorUnits / 20n) : money(current.currency, 0n);
          const posting = ledger.creditConfirmedFunding({
            amount: current.amount,
            fee,
            restricted,
            now,
            idempotencyKey: `${current.idempotencyKey}:credit`,
          });
          return saveFunding(
            Object.freeze({
              ...current,
              state: 'FIAT_CREDITED',
              providerConfirmationId: `prov_${fundingId}`,
              creditedJournalRef: posting.postingId,
            }),
          );
        }
        case 'REJECT':
          return transition('FUNDING_REJECTED');
        case 'DISPUTE':
          return transition('FUNDING_DISPUTED');
        case 'PROVIDER_REVERSAL': {
          const ledger = ledgerForCustomer(current.customerId, current.currency);
          ledger.applyReversal({
            amount: current.amount,
            now,
            idempotencyKey: `${current.idempotencyKey}:reversal`,
          });
          return transition('FUNDING_EXCEPTION', { creditedJournalRef: null });
        }
        default:
          return Object.freeze({ code: 'UNKNOWN_EVENT' });
      }
    },

    createPurchaseIntent(input) {
      if (store.processedPurchaseKeys.has(input.idempotencyKey)) {
        const existing = [...store.purchases.values()].find((p) => p.idempotencyKey === input.idempotencyKey);
        if (existing) return existing;
        return Object.freeze({ code: 'DUPLICATE_PURCHASE' });
      }
      if (!assertNativeTargetOnly(input.targetNativeAsset)) {
        return Object.freeze({ code: 'PROHIBITED_NATIVE_ASSET' });
      }
      const purchaseId = `pur_${randomUUID().replace(/-/g, '')}`;
      const row: NativeAssetPurchaseIntent = Object.freeze({
        purchaseId,
        customerId: input.customerId,
        fundingSource: input.fundingSource,
        fundingCurrency: input.currency,
        requestedFundingAmount: money(input.currency, input.amountMinor),
        targetNativeAsset: input.targetNativeAsset as NativeAssetPurchaseIntent['targetNativeAsset'],
        targetWalletRef: input.walletRef,
        purchaseExecutionPreference: 'MARKET',
        maximumFees: money(input.currency, input.amountMinor / 50n),
        minimumAcceptableNativeQuantity: input.minimumNativeQuantity ?? 1n,
        quoteReference: null,
        complianceEvidence: Object.freeze([]),
        authorizationReference: null,
        expiresAt: asUtcInstant(new Date(Date.parse(input.now) + 3_600_000).toISOString()),
        idempotencyKey: input.idempotencyKey,
        createdAt: input.now,
        updatedAt: input.now,
        userState: input.fundingId ? 'FUNDS_AVAILABLE' : 'FUNDING_PENDING',
        fundingState: 'FUNDING_REQUESTED',
        fundingId: input.fundingId ?? null,
        capsuleCommitmentId: null,
        atlasCertificateDigest: null,
        nativeDeliveredQuantity: 0n,
        fiatReservedMinor: 0n,
        exchangeOrderRef: null,
        reversalRiskAccepted: false,
        mintsNative: false,
      });
      store.processedPurchaseKeys.add(input.idempotencyKey);
      return savePurchase(row);
    },

    requestPurchaseQuote(purchaseId, now) {
      const intent = store.purchases.get(purchaseId);
      if (!intent) return Object.freeze({ code: 'PURCHASE_NOT_FOUND' });
      const quote = exchange.quote({
        customerId: intent.customerId,
        targetNativeAsset: intent.targetNativeAsset,
        spendFiat: intent.requestedFundingAmount,
        preference: intent.purchaseExecutionPreference,
        minimumNativeQuantity: intent.minimumAcceptableNativeQuantity,
        now,
      });
      if (!quote.liquidityAvailable) {
        return savePurchase(Object.freeze({ ...intent, userState: 'REJECTED', updatedAt: now }));
      }
      return savePurchase(
        Object.freeze({
          ...intent,
          quoteReference: quote.quoteRef,
          userState: 'QUOTE_AVAILABLE',
          updatedAt: now,
        }),
      );
    },

    authorizePurchase(purchaseId, input) {
      const intent = store.purchases.get(purchaseId);
      if (!intent) return Object.freeze({ code: 'PURCHASE_NOT_FOUND' });
      if (!intent.quoteReference) return Object.freeze({ code: 'QUOTE_REQUIRED' });
      const quote = exchange.peekQuote(intent.quoteReference);
      if (!quote) return Object.freeze({ code: 'QUOTE_NOT_FOUND' });
      if (Date.parse(input.authorizedAt) > Date.parse(quote.expiresAt)) {
        return savePurchase(Object.freeze({ ...intent, userState: 'EXPIRED', updatedAt: input.authorizedAt }));
      }
      const ledger = ledgerForCustomer(intent.customerId, intent.fundingCurrency);
      const funding = intent.fundingId ? store.fundings.get(intent.fundingId) : null;
      const fundingFinal = !funding || funding.state === 'FIAT_CREDITED';
      const eligibility = evaluatePurchaseEligibility({
        intent,
        identityVerified: true,
        jurisdictionAllowed: true,
        accountActive: true,
        sanctionsClear: true,
        fundingFinal,
        availableFundsMinor: ledger.balance().availableMinor,
        exchangeCapable: true,
        walletReady: true,
        customerAuthorized: true,
        dailyLimitRemainingMinor: 10_000_000n,
        institutionalPolicyAllowed: true,
      });
      if (!eligibility.eligible) {
        return savePurchase(
          Object.freeze({ ...intent, userState: 'REJECTED', updatedAt: input.authorizedAt }),
        );
      }
      if (funding?.reversible && !input.acceptReversalRisk) {
        return Object.freeze({ code: 'REVERSAL_RISK_NOT_ACCEPTED' });
      }
      const reserve = ledger.reserveForPurchase({
        amount: intent.requestedFundingAmount,
        now: input.authorizedAt,
        idempotencyKey: `${intent.idempotencyKey}:reserve`,
      });
      return savePurchase(
        Object.freeze({
          ...intent,
          userState: 'PURCHASE_AUTHORIZED',
          authorizationReference: Object.freeze({
            authorizationRef: input.authorizationRef,
            kernelDecisionRef: null,
            executionAuthorityDigest: null,
            authorizedAt: input.authorizedAt,
            expiresAt: input.expiresAt,
          }),
          fiatReservedMinor: reserve.amountMinor,
          reversalRiskAccepted: Boolean(input.acceptReversalRisk),
          updatedAt: input.authorizedAt,
        }),
      );
    },

    confirmPurchase(purchaseId, now, idempotencyKey) {
      const intent = store.purchases.get(purchaseId);
      if (!intent) return Object.freeze({ code: 'PURCHASE_NOT_FOUND' });
      if (intent.userState !== 'PURCHASE_AUTHORIZED') {
        return Object.freeze({ code: 'NOT_AUTHORIZED' });
      }
      if (!intent.quoteReference) return Object.freeze({ code: 'QUOTE_REQUIRED' });
      const order = exchange.submitOrder({
        quoteRef: intent.quoteReference,
        customerId: intent.customerId,
        walletRef: intent.targetWalletRef,
        idempotencyKey,
        now,
      });
      if (order.status === 'REJECTED') {
        const userState: PurchaseUserState =
          order.reason === 'QUOTE_EXPIRED' ? 'EXPIRED' : order.reason === 'INSUFFICIENT_LIQUIDITY' ? 'REJECTED' : 'REJECTED';
        return savePurchase(Object.freeze({ ...intent, userState, updatedAt: now, exchangeOrderRef: order.orderRef }));
      }
      const funding = intent.fundingId ? store.fundings.get(intent.fundingId) : null;
      if (funding?.reversible && !intent.reversalRiskAccepted) {
        return Object.freeze({ code: 'DELIVERY_BLOCKED_REVERSIBLE_FUNDING' });
      }
      const capsule = buildOnRampEconomicSettlementCapsule({
        intent,
        fundingProviderRef: funding?.providerRef ?? 'internal_balance',
        fiatSettled: intent.requestedFundingAmount,
        nativeDelivered: order.filledNativeQuantity,
        walletRef: intent.targetWalletRef,
        now,
      });
      const atlas = bindOnRampToAtlasReconciliation({
        institutionId: intent.customerId,
        purchaseId: intent.purchaseId,
        capsuleCommitmentId: capsule.commitmentId,
        now,
      });
      const userState: PurchaseUserState =
        order.status === 'PARTIALLY_FILLED' ? 'PARTIALLY_FILLED' : order.status === 'FILLED' ? 'COMPLETED' : 'SETTLEMENT_PENDING';
      return savePurchase(
        Object.freeze({
          ...intent,
          userState,
          exchangeOrderRef: order.orderRef,
          nativeDeliveredQuantity: order.filledNativeQuantity,
          capsuleCommitmentId: capsule.commitmentId,
          atlasCertificateDigest: atlas.certificateDigest,
          updatedAt: now,
        }),
      );
    },

    getPurchase(purchaseId) {
      return store.purchases.get(purchaseId) ?? null;
    },

    getFunding(fundingId) {
      return store.fundings.get(fundingId) ?? null;
    },
  };
}