/**
 * Consumer BFF — PRISM native asset fiat off-ramp.
 * Orchestration only; canonical Exchange, custody, and payments remain authoritative.
 */

import { asCurrencyCode, isCurrencyCode } from '../../../../packages/domain/src/currency.ts';
import { asUtcInstant } from '../../../../packages/domain/src/time.ts';
import { asCustomerId } from '../../../../packages/domain/src/customer.ts';
import { createNativeAssetOffRampRuntime } from '../../../../packages/payments/src/prism-native-off-ramp/runtime.ts';
import { createAlphaOffRampExchangePort } from '../../../../packages/sunrey-exchange/src/prism-off-ramp/alpha-port.ts';
import { OFF_RAMP_POLICY_VERSION } from '../../../../packages/payments/src/prism-native-off-ramp/constants.ts';
import type { OffRampPayoutRoute } from '../../../../packages/payments/src/prism-native-off-ramp/types.ts';
import { bffError, type BffErrorEnvelope } from './errors.ts';
import type { BffPrincipal } from './ports.ts';

const DEFAULT_EXPIRY = asUtcInstant('2099-01-01T00:00:00.000Z');

export type PrismOffRampBffSurface = {
  saleQuote(principal: BffPrincipal, body: Record<string, unknown>, requestId: string): Record<string, unknown> | BffErrorEnvelope;
  authorizeSale(principal: BffPrincipal, saleId: string, requestId: string): Record<string, unknown> | BffErrorEnvelope;
  saleStatus(principal: BffPrincipal, saleId: string, requestId: string): Record<string, unknown> | BffErrorEnvelope;
  fiatProceeds(principal: BffPrincipal, requestId: string): Record<string, unknown> | BffErrorEnvelope;
  withdrawalQuote(principal: BffPrincipal, body: Record<string, unknown>, requestId: string): Record<string, unknown> | BffErrorEnvelope;
  authorizeWithdrawal(principal: BffPrincipal, withdrawalId: string, requestId: string): Record<string, unknown> | BffErrorEnvelope;
  withdrawalStatus(principal: BffPrincipal, withdrawalId: string, requestId: string): Record<string, unknown> | BffErrorEnvelope;
};

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function big(value: unknown): bigint {
  try {
    return BigInt(str(value) ?? '0');
  } catch {
    return 0n;
  }
}

function currencyFromBody(value: unknown) {
  const code = str(value);
  return code && isCurrencyCode(code) ? code : asCurrencyCode('USD');
}

export function createPrismOffRampBffSurface(): PrismOffRampBffSurface {
  const runtime = createNativeAssetOffRampRuntime({
    ports: { exchange: createAlphaOffRampExchangePort() },
  });

  function ensureCustomer(principal: BffPrincipal, usdAccountId: string, native?: { sunrey?: bigint; moonrey?: bigint }) {
    if (!runtime.exchange.walletRegistered(principal.customerId)) {
      runtime.registerCustomer({
        customerId: principal.customerId,
        usdAccountId,
        sunrey: native?.sunrey ?? 0n,
        moonrey: native?.moonrey ?? 0n,
      });
    }
  }

  return {
    saleQuote(principal, body, requestId) {
      const usdAccount = str(body.usdAccountId) ?? `acct_${principal.customerId}`;
      ensureCustomer(principal, usdAccount, {
        sunrey: big(body.sunreyBalance),
        moonrey: big(body.moonreyBalance),
      });
      const asset = body.nativeAssetId === 'MOONREY_COIN' ? 'MOONREY_COIN' : 'SUNREY_COIN';
      const intent = runtime.createSaleIntent({
        authorizedPrincipal: asCustomerId(principal.customerId),
        sourceWalletRef: str(body.walletRef) ?? `wallet_${principal.customerId}`,
        nativeAssetId: asset,
        nativeQuantity: big(body.quantity),
        settlementCurrency: currencyFromBody(body.currency),
        minimumFiatProceedsMinor: big(body.minimumProceedsMinor),
        maximumFeesMinor: big(body.maximumFeesMinor) || 10_000_000n,
        maximumSlippageBps: Number(body.maximumSlippageBps ?? 500),
        policyRef: OFF_RAMP_POLICY_VERSION,
        expiresAt: DEFAULT_EXPIRY,
        idempotencyKey: str(body.idempotencyKey) ?? `bff_sale_${principal.customerId}_${Date.now()}`,
        orderKind: body.orderKind === 'LIMIT' ? 'LIMIT' : 'MARKET',
        limitPriceUnits: body.limitPriceUnits != null ? big(body.limitPriceUnits) : 10_000n,
        requireFullFill: body.requireFullFill === true,
      });
      const quote = runtime.quoteSale(intent.saleId);
      if ('ok' in quote && quote.ok === false) {
        return bffError({ errorCode: 'VALIDATION', category: 'VALIDATION', message: quote.reason, retryable: false, requestId });
      }
      return {
        saleId: intent.saleId,
        quote,
        noFixedRedemption: true,
        productionMoneyMovement: false,
      };
    },
    authorizeSale(principal, saleId, requestId) {
      const record = runtime.sales.get(saleId);
      if (!record || record.intent.authorizedPrincipal !== principal.customerId) {
        return bffError({ errorCode: 'NOT_FOUND', category: 'NOT_FOUND', message: 'sale not found', retryable: false, requestId });
      }
      const authorized = runtime.authorizeSale(saleId, `bff_auth_${requestId}`);
      if ('ok' in authorized && authorized.ok === false) {
        return bffError({ errorCode: 'VALIDATION', category: 'VALIDATION', message: authorized.reason, retryable: false, requestId });
      }
      const submitted = runtime.reserveAndSubmitSale(saleId);
      if ('ok' in submitted) {
        return bffError({ errorCode: 'VALIDATION', category: 'VALIDATION', message: submitted.reason, retryable: false, requestId });
      }
      return { sale: submitted, disclosureRef: submitted.disclosureRef, noGuaranteedRedemptionPrice: true };
    },
    saleStatus(principal, saleId, requestId) {
      const record = runtime.sales.get(saleId);
      if (!record || record.intent.authorizedPrincipal !== principal.customerId) {
        return bffError({ errorCode: 'NOT_FOUND', category: 'NOT_FOUND', message: 'sale not found', retryable: false, requestId });
      }
      return { sale: record };
    },
    fiatProceeds(principal, _requestId) {
      const usdAccount = `acct_${principal.customerId}`;
      return { accountRef: usdAccount, availableMinor: runtime.availableFiatProceeds(usdAccount).toString() };
    },
    withdrawalQuote(principal, body, requestId) {
      const usdAccount = str(body.usdAccountId) ?? `acct_${principal.customerId}`;
      ensureCustomer(principal, usdAccount);
      const ben = runtime.beneficiaries.values().next().value;
      if (!ben) {
        return bffError({ errorCode: 'VALIDATION', category: 'VALIDATION', message: 'beneficiary_required', retryable: false, requestId });
      }
      const route = (str(body.payoutRoute) ?? 'DOMESTIC_BANK') as OffRampPayoutRoute;
      const intent = runtime.createWithdrawalIntent({
        authorizedPrincipal: asCustomerId(principal.customerId),
        sourceFiatAccountRef: usdAccount,
        availableWithdrawalMinor: big(body.amountMinor),
        currency: currencyFromBody(body.currency),
        verifiedBeneficiaryId: ben.beneficiaryId,
        destinationAccountRef: ben.accountCoordinate.coordinateRef,
        payoutRoute: route,
        applicableFeesMinor: big(body.feesMinor) || 100n,
        complianceEvidenceRefs: ['bff_kyc_sim'],
        expiresAt: DEFAULT_EXPIRY,
        idempotencyKey: str(body.idempotencyKey) ?? `bff_wdr_${principal.customerId}_${Date.now()}`,
        beneficiary: ben,
      });
      const quote = runtime.quoteWithdrawal(intent.withdrawalId);
      if ('ok' in quote && quote.ok === false) {
        return bffError({ errorCode: 'VALIDATION', category: 'VALIDATION', message: quote.reason, retryable: false, requestId });
      }
      return { withdrawalId: intent.withdrawalId, quote, separateFromSaleAuthorization: true };
    },
    authorizeWithdrawal(principal, withdrawalId, requestId) {
      const record = runtime.withdrawals.get(withdrawalId);
      if (!record || record.intent.authorizedPrincipal !== principal.customerId) {
        return bffError({ errorCode: 'NOT_FOUND', category: 'NOT_FOUND', message: 'withdrawal not found', retryable: false, requestId });
      }
      const ben = runtime.beneficiaries.get(record.intent.verifiedBeneficiaryId);
      if (!ben) {
        return bffError({ errorCode: 'VALIDATION', category: 'VALIDATION', message: 'beneficiary_missing', retryable: false, requestId });
      }
      const authorized = runtime.authorizeWithdrawal(withdrawalId, {
        authorizationReference: `bff_wauth_${requestId}`,
        beneficiary: ben,
      });
      if ('ok' in authorized) {
        return bffError({ errorCode: 'VALIDATION', category: 'VALIDATION', message: authorized.reason, retryable: false, requestId });
      }
      return { withdrawal: authorized, capsuleCommitmentId: authorized.capsuleCommitmentId };
    },
    withdrawalStatus(principal, withdrawalId, requestId) {
      const record = runtime.withdrawals.get(withdrawalId);
      if (!record || record.intent.authorizedPrincipal !== principal.customerId) {
        return bffError({ errorCode: 'NOT_FOUND', category: 'NOT_FOUND', message: 'withdrawal not found', retryable: false, requestId });
      }
      return { withdrawal: record };
    },
  };
}