import { createHash, randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import type { NativeAssetPurchaseIntent } from './types.ts';

const SFF_PROTOCOL_VERSION = '3.0.0' as const;

export type OnRampProtocolMoney = {
  readonly kind: 'MONEY_MINOR_UNITS';
  readonly currency: string;
  readonly minorUnits: string;
};

export type OnRampEconomicSettlementCapsule = {
  readonly schema: string;
  readonly protocolVersion: typeof SFF_PROTOCOL_VERSION;
  readonly objectId: string;
  readonly commitmentId: string;
  readonly privacyClass: 'INSTITUTIONAL_CONFIDENTIAL';
  readonly capsuleLabel: string;
  readonly legs: readonly OnRampSettlementLeg[];
  readonly settlementMode: 'SEQUENTIAL';
  readonly correlation: Record<string, unknown>;
  readonly replay: { readonly nonce: string; readonly issuedAt: string; readonly expiresAt: string };
  readonly createdAt: UtcInstant;
};

export type OnRampSettlementLeg = {
  readonly legIndex: string;
  readonly direction: 'DEBIT' | 'CREDIT';
  readonly amount: OnRampProtocolMoney;
  readonly counterpartyRef: string;
  readonly assetRail: 'FIAT_LEDGER' | 'CHAIN_NATIVE';
  readonly commitmentId: string;
};

export type OnRampCapsuleInput = {
  readonly intent: NativeAssetPurchaseIntent;
  readonly fundingProviderRef: string;
  readonly fiatSettled: Money;
  readonly nativeDelivered: bigint;
  readonly walletRef: string;
  readonly now: UtcInstant;
};

function protocolMoney(amount: Money): OnRampProtocolMoney {
  return Object.freeze({
    kind: 'MONEY_MINOR_UNITS',
    currency: amount.currency,
    minorUnits: amount.minorUnits.toString(),
  });
}

export function buildOnRampEconomicSettlementCapsule(input: OnRampCapsuleInput): OnRampEconomicSettlementCapsule {
  const objectId = `esc_${randomUUID().replace(/-/g, '')}`;
  const correlation = Object.freeze({
    bundleId: `corr_${input.intent.purchaseId}`,
    economicMessageId: input.intent.purchaseId,
    purchaseId: input.intent.purchaseId,
    fundingId: input.intent.fundingId,
    executionId: input.intent.exchangeOrderRef,
    externalSettlementId: input.fundingProviderRef,
  });

  const fiatLeg: OnRampSettlementLeg = Object.freeze({
    legIndex: '0',
    direction: 'DEBIT',
    amount: protocolMoney(input.fiatSettled),
    counterpartyRef: input.fundingProviderRef,
    assetRail: 'FIAT_LEDGER',
    commitmentId: createHash('sha256').update(`${objectId}:fiat`).digest('hex'),
  });

  const nativeLeg: OnRampSettlementLeg = Object.freeze({
    legIndex: '1',
    direction: 'CREDIT',
    amount: protocolMoney(Money.fromMinorUnits(input.nativeDelivered, input.intent.targetNativeAsset)),
    counterpartyRef: input.walletRef,
    assetRail: 'CHAIN_NATIVE',
    commitmentId: createHash('sha256').update(`${objectId}:native`).digest('hex'),
  });

  const commitmentId = createHash('sha256')
    .update(JSON.stringify({ purchaseId: input.intent.purchaseId, legs: [fiatLeg.commitmentId, nativeLeg.commitmentId] }))
    .digest('hex');

  return Object.freeze({
    schema: 'sunrey.sff3.settlement-capsule.v1',
    protocolVersion: SFF_PROTOCOL_VERSION,
    objectId,
    commitmentId,
    privacyClass: 'INSTITUTIONAL_CONFIDENTIAL',
    capsuleLabel: 'PRISM_NATIVE_ASSET_FIAT_ONRAMP',
    legs: Object.freeze([fiatLeg, nativeLeg]),
    settlementMode: 'SEQUENTIAL',
    correlation,
    replay: Object.freeze({
      nonce: input.intent.idempotencyKey,
      issuedAt: input.intent.createdAt,
      expiresAt: input.intent.expiresAt,
    }),
    createdAt: input.now,
  });
}