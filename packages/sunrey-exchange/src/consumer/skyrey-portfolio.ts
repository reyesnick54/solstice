import type { UtcInstant } from '../../../domain/src/time.ts';
import type { ExchangeAccountId } from '../ids.ts';
import { SKYREY_COIN_NATIVE_ASSET_ID } from '../ids.ts';
import type { NativeClearingEngine } from '../native-clearing/engine.ts';
import type { ConsumerSkyreyStateEnvelope } from '../../../kernel/src/policy/skyrey-consumer-gate.ts';
import type { ValueSourceKind } from './taxonomy.ts';
import type { ConsumerHoldingProjection } from './types.ts';

export type ConsumerSkyreyHoldingProjection = ConsumerHoldingProjection &
  Readonly<{
    readonly assetId: 'SKYREY_COIN';
    readonly availableQuantity: bigint;
    readonly challengeHeldQuantity: bigint;
    readonly testCoinLabel: ConsumerSkyreyStateEnvelope['testCoinLabel'];
    readonly dataState: ConsumerSkyreyStateEnvelope['dataState'];
    readonly networkState: ConsumerSkyreyStateEnvelope['networkState'];
  }>;

export function projectSkyreyHolding(input: {
  readonly engine: NativeClearingEngine;
  readonly accountId: ExchangeAccountId;
  readonly challengeHeld: bigint;
  readonly state: ConsumerSkyreyStateEnvelope;
  readonly referenceUnits: bigint | null;
  readonly valueSource: ValueSourceKind;
  readonly now: UtcInstant;
}): ConsumerSkyreyHoldingProjection {
  const position = input.engine.position(input.accountId, SKYREY_COIN_NATIVE_ASSET_ID);
  const informationalMarketValue =
    input.referenceUnits === null ? null : position.available * input.referenceUnits;
  return Object.freeze({
    assetId: 'SKYREY_COIN',
    quantity: position.available,
    availableQuantity: position.available,
    challengeHeldQuantity: input.challengeHeld,
    source: 'CHAIN',
    reserved: position.reserved,
    pendingSettlement: position.pendingSettlement,
    informationalMarketValue,
    valueSource: input.valueSource,
    valueTimestamp: input.referenceUnits === null ? null : input.now,
    redemptionValueGuaranteed: false,
    testCoinLabel: input.state.testCoinLabel,
    dataState: input.state.dataState,
    networkState: input.state.networkState,
  });
}