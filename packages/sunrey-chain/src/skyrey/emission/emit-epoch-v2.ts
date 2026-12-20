import type { WithoutI1ForbiddenFieldNames } from './i1-type-guard.ts';

export const EMIT_EPOCH_PAYLOAD_TAG_V2 = 'NativeAssetEmitEpochV2' as const;
export const EMIT_EPOCH_TX_VERSION_V2 = 2 as const;
export const NATIVE_ASSET_EMIT_EPOCH_OP = 'NATIVE_ASSET_EMIT_EPOCH' as const;

/**
 * Work-indexed SkyRey epoch emission wire payload (v2). Superset of v1 digests with explicit settlement binding.
 */
export type EmitEpochV2Payload = WithoutI1ForbiddenFieldNames<{
  readonly version: typeof EMIT_EPOCH_TX_VERSION_V2;
  readonly assetId: 'SKYREY_COIN';
  readonly epoch: bigint;
  readonly emissionRecordDigest: Uint8Array;
  readonly civicSettlementRootDigest: Uint8Array;
  readonly totalQuantity: bigint;
  readonly distributionRoot: Uint8Array;
  readonly parameterSetVersion: string;
}>;

export function assertEmitEpochV2Payload(payload: EmitEpochV2Payload): void {
  if (payload.version !== EMIT_EPOCH_TX_VERSION_V2) {
    throw new TypeError('EMIT_EPOCH v2 version mismatch');
  }
  if (payload.assetId !== 'SKYREY_COIN') {
    throw new TypeError('EMIT_EPOCH v2 is SkyRey-only');
  }
  if (payload.emissionRecordDigest.length !== 32 || payload.civicSettlementRootDigest.length !== 32) {
    throw new TypeError('EMIT_EPOCH v2 digests must be 32 bytes');
  }
  if (payload.distributionRoot.length !== 32) {
    throw new TypeError('distribution root must be 32 bytes');
  }
  if (payload.totalQuantity <= 0n) {
    throw new TypeError('totalQuantity must be positive');
  }
}