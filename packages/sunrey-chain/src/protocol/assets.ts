export const NATIVE_ASSET_IDS = ['SUNREY_COIN', 'MOONREY_COIN', 'SKYREY_COIN'] as const;
export type NativeAssetId = (typeof NATIVE_ASSET_IDS)[number];

export const NATIVE_ASSET_PROTO_IDS: { readonly [K in NativeAssetId]: number } = {
  SUNREY_COIN: 1,
  MOONREY_COIN: 2,
  SKYREY_COIN: 3,
};

export const NATIVE_ASSET_PROTOCOL_KEYS: { readonly [K in NativeAssetId]: string } = {
  SUNREY_COIN: 'sunrey.asset.sunrey_coin',
  MOONREY_COIN: 'sunrey.asset.moonrey_coin',
  SKYREY_COIN: 'sunrey.asset.skyrey_coin',
};

export const NATIVE_ASSET_TICKER_STATUS = 'NOT_ASSIGNED' as const;

/** Chunk 71 dual-economy native pair (SkyRey is a separate third native asset). */
export const DUAL_ECONOMY_ASSET_IDS = Object.freeze(['SUNREY_COIN', 'MOONREY_COIN'] as const);
export type DualEconomyAssetId = (typeof DUAL_ECONOMY_ASSET_IDS)[number];

export const NATIVE_ASSET_OPERATION = {
  TRANSFER: 'TRANSFER',
  ISSUE: 'ISSUE',
  BURN: 'BURN',
} as const;
export type NativeAssetOperation = (typeof NATIVE_ASSET_OPERATION)[keyof typeof NATIVE_ASSET_OPERATION];

export const NATIVE_ASSET_OPERATION_IDS: { readonly [K in NativeAssetOperation]: number } = {
  TRANSFER: 1,
  ISSUE: 2,
  BURN: 3,
};

export function nativeAssetIdFromProto(id: number): NativeAssetId | null {
  if (id === 1) {
    return 'SUNREY_COIN';
  }
  if (id === 2) {
    return 'MOONREY_COIN';
  }
  if (id === 3) {
    return 'SKYREY_COIN';
  }
  return null;
}

export function nativeAssetOperationFromId(id: number): NativeAssetOperation | null {
  if (id === 1) {
    return 'TRANSFER';
  }
  if (id === 2) {
    return 'ISSUE';
  }
  if (id === 3) {
    return 'BURN';
  }
  return null;
}

export function moonreyIssuanceActivated(): false {
  return false;
}

export function skyreyGenericIssuePermitted(): false {
  return false;
}

export type NativeAssetDescriptor = Readonly<{
  readonly id: NativeAssetId;
  readonly protocolKey: string;
  readonly protoId: number;
  readonly emissionOnly: boolean;
  readonly tickerStatus: typeof NATIVE_ASSET_TICKER_STATUS;
}>;

/** Registry-backed native asset descriptors (no hard-coded asset count cap). */
export const NATIVE_ASSET_DESCRIPTORS: { readonly [K in NativeAssetId]: NativeAssetDescriptor } = Object.freeze({
  SUNREY_COIN: Object.freeze({
    id: 'SUNREY_COIN',
    protocolKey: NATIVE_ASSET_PROTOCOL_KEYS.SUNREY_COIN,
    protoId: NATIVE_ASSET_PROTO_IDS.SUNREY_COIN,
    emissionOnly: false,
    tickerStatus: NATIVE_ASSET_TICKER_STATUS,
  }),
  MOONREY_COIN: Object.freeze({
    id: 'MOONREY_COIN',
    protocolKey: NATIVE_ASSET_PROTOCOL_KEYS.MOONREY_COIN,
    protoId: NATIVE_ASSET_PROTO_IDS.MOONREY_COIN,
    emissionOnly: false,
    tickerStatus: NATIVE_ASSET_TICKER_STATUS,
  }),
  SKYREY_COIN: Object.freeze({
    id: 'SKYREY_COIN',
    protocolKey: NATIVE_ASSET_PROTOCOL_KEYS.SKYREY_COIN,
    protoId: NATIVE_ASSET_PROTO_IDS.SKYREY_COIN,
    emissionOnly: true,
    tickerStatus: NATIVE_ASSET_TICKER_STATUS,
  }),
});