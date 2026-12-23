/**
 * SkyRey epoch emission transaction builder and validator (NATIVE_ASSET_EMIT_EPOCH).
 * Wire format must match `packages/sunrey-chain/rust/crates/native-assets/src/emit_epoch.rs`.
 */

import { createHash } from 'node:crypto';

import { domainPayload, encodeString, encodeU32, encodeU64 } from '../blocks/codec.ts';
import type { WithoutI1ForbiddenFieldNames } from '../skyrey/emission/i1-type-guard.ts';
import { compareAsciiEpochLabels, validateAsciiEpochLabel } from './wise.ts';

export const EMIT_EPOCH_PAYLOAD_TAG = 'NativeAssetEmitEpochV1' as const;
export const EMIT_EPOCH_PAYLOAD_TAG_V2 = 'NativeAssetEmitEpochV2' as const;
export const EMIT_EPOCH_PAYLOAD_TAG_V3 = 'NativeAssetEmitEpochV3' as const;
export const EMIT_EPOCH_TX_VERSION = 1 as const;
export const EMIT_EPOCH_TX_VERSION_V2 = 2 as const;
export const EMIT_EPOCH_TX_VERSION_V3 = 3 as const;
export const SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2 =
  'skyrey.emission.params.development.v2' as const;
export const SKYREY_CHALLENGE_WINDOW_BLOCKS_TESTNET = 14n * 24n * 60n * 60n;
export const NATIVE_ASSET_EMIT_EPOCH_OP = 'NATIVE_ASSET_EMIT_EPOCH' as const;
export const SKYREY_COIN_ID = 'SKYREY_COIN' as const;
export const SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION = 'skyrey.emission.params.development.v1' as const;
export const SKYREY_TESTNET_PARAMETER_SET_VERSION = 'skyrey.emission.params.testnet.v2' as const;
export const SKYREY_TESTNET_PARAMETER_SET_VERSION_V3 = 'skyrey.emission.params.testnet.v3' as const;
export const SKYREY_TESTNET_V3_CHALLENGE_WINDOW_BLOCKS = 10n;
export const SKYREY_TESTNET_BLOCKS_PER_EPOCH_V3 = 6n;
export const SKYREY_TESTNET_MAX_EPOCHS_V3 = 520n;
export const SKYREY_EPOCH_CAP_DEVELOPMENT = 10_000_000_000_000n;

export const DISTRIBUTION_LEAF_DOMAIN = 'sunrey/civic/distribution_leaf/v1' as const;
export const DISTRIBUTION_MERKLE_DOMAIN = 'sunrey.merkle.v1' as const;
export const BLIND_VOUCHER_DISTRIBUTION_ROOT_DOMAIN =
  'sunrey/skyrey/blind_voucher_distribution_root/v1' as const;
export const BLIND_VOUCHER_DISTRIBUTION_ROOT_LABEL = 'VOUCHER_POOL_V1' as const;

export type DistributionEntry = {
  readonly recipient: string;
  readonly quantity: bigint;
};

export type SettlementContribution = {
  readonly epochPseudonym: string;
  readonly deltaRMinor: bigint;
};

export type EmitEpochPayload = WithoutI1ForbiddenFieldNames<{
  readonly version: number;
  readonly assetId: typeof SKYREY_COIN_ID;
  readonly epoch: bigint;
  readonly settlementRootDigest?: Uint8Array;
  readonly voucherIssuanceManifestDigest?: Uint8Array;
  readonly emissionRecordDigest: Uint8Array;
  readonly totalQuantity: bigint;
  readonly distributionRoot: Uint8Array;
  readonly distribution: readonly DistributionEntry[];
  readonly contributions: readonly SettlementContribution[];
  readonly parameterSetVersion: string;
}>;

function encodeU128(value: bigint): Buffer {
  const out = Buffer.alloc(16);
  const hi = value >> 64n;
  const lo = value & ((1n << 64n) - 1n);
  out.writeBigUInt64BE(hi);
  out.writeBigUInt64BE(lo, 8);
  return out;
}

function encodeBytes(value: Uint8Array): Buffer {
  return Buffer.concat([encodeU32(value.length), Buffer.from(value)]);
}

function domainHash(domain: string, payload: Buffer): Buffer {
  return createHash('sha256').update(domainPayload(domain, payload)).digest();
}

export function distributionLeafHash(recipient: string, quantity: bigint): Buffer {
  const payload = Buffer.concat([encodeString(recipient), encodeU128(quantity)]);
  return domainHash(DISTRIBUTION_LEAF_DOMAIN, payload);
}

/** Distribution root when epoch rewards fund the blind voucher pool (EMIT_EPOCH v3). */
export function blindVoucherDistributionRootSentinel(): Buffer {
  return domainHash(
    BLIND_VOUCHER_DISTRIBUTION_ROOT_DOMAIN,
    Buffer.from(BLIND_VOUCHER_DISTRIBUTION_ROOT_LABEL, 'utf8'),
  );
}

export function distributionMerkleRoot(entries: readonly DistributionEntry[]): Buffer {
  if (entries.length === 0) {
    return domainHash(DISTRIBUTION_MERKLE_DOMAIN, Buffer.from('empty', 'utf8'));
  }
  const sorted = [...entries].sort((a, b) => compareAsciiEpochLabels(a.recipient, b.recipient));
  let level = sorted.map((entry) => distributionLeafHash(entry.recipient, entry.quantity));
  while (level.length > 1) {
    const next: Buffer[] = [];
    for (let index = 0; index < level.length; index += 2) {
      if (index + 1 >= level.length) {
        next.push(level[index]!);
        continue;
      }
      const payload = Buffer.concat([level[index]!, level[index + 1]!]);
      next.push(domainHash(DISTRIBUTION_MERKLE_DOMAIN, payload));
    }
    level = next;
  }
  return level[0]!;
}

function emitEpochTagAndVersion(payload: EmitEpochPayload): {
  readonly tag:
    | typeof EMIT_EPOCH_PAYLOAD_TAG
    | typeof EMIT_EPOCH_PAYLOAD_TAG_V2
    | typeof EMIT_EPOCH_PAYLOAD_TAG_V3;
  readonly version: number;
} {
  if (payload.version === EMIT_EPOCH_TX_VERSION_V3) {
    return { tag: EMIT_EPOCH_PAYLOAD_TAG_V3, version: EMIT_EPOCH_TX_VERSION_V3 };
  }
  if (payload.version === EMIT_EPOCH_TX_VERSION_V2) {
    return { tag: EMIT_EPOCH_PAYLOAD_TAG_V2, version: EMIT_EPOCH_TX_VERSION_V2 };
  }
  return { tag: EMIT_EPOCH_PAYLOAD_TAG, version: EMIT_EPOCH_TX_VERSION };
}

export function encodeEmitEpochPayload(payload: EmitEpochPayload): Buffer {
  const { tag, version } = emitEpochTagAndVersion(payload);
  const parts: Buffer[] = [
    encodeString(tag),
    encodeU32(version),
    encodeString(NATIVE_ASSET_EMIT_EPOCH_OP),
    encodeString(payload.assetId),
    encodeU64(payload.epoch),
  ];
  if (payload.version >= EMIT_EPOCH_TX_VERSION_V2) {
    if (!payload.settlementRootDigest || payload.settlementRootDigest.length !== 32) {
      throw new TypeError('v2 EMIT_EPOCH requires settlementRootDigest');
    }
    parts.push(encodeBytes(payload.settlementRootDigest));
  }
  if (payload.version >= EMIT_EPOCH_TX_VERSION_V3) {
    if (!payload.voucherIssuanceManifestDigest || payload.voucherIssuanceManifestDigest.length !== 32) {
      throw new TypeError('v3 EMIT_EPOCH requires voucherIssuanceManifestDigest');
    }
    parts.push(encodeBytes(payload.voucherIssuanceManifestDigest));
  }
  parts.push(
    encodeBytes(payload.emissionRecordDigest),
  );
  if (payload.version >= EMIT_EPOCH_TX_VERSION_V2) {
    parts.push(encodeU32(payload.contributions.length));
    for (const entry of payload.contributions) {
      parts.push(encodeString(entry.epochPseudonym), encodeU128(entry.deltaRMinor));
    }
  }
  parts.push(
    encodeU128(payload.totalQuantity),
    encodeBytes(payload.distributionRoot),
    encodeU32(payload.distribution.length),
  );
  for (const entry of payload.distribution) {
    parts.push(encodeString(entry.recipient), encodeU128(entry.quantity));
  }
  parts.push(encodeString(payload.parameterSetVersion));
  return Buffer.concat(parts);
}

export type EmitEpochValidationResult =
  | { readonly ok: true; readonly encoded: Buffer }
  | { readonly ok: false; readonly code: string };

export function validateEmitEpochPayload(payload: EmitEpochPayload): EmitEpochValidationResult {
  if (payload.assetId !== SKYREY_COIN_ID) {
    return { ok: false, code: 'WRONG_ASSET' };
  }
  if (payload.emissionRecordDigest.length !== 32) {
    return { ok: false, code: 'SCHEMA_INVALID' };
  }
  const testnetParameterSet =
    payload.parameterSetVersion === SKYREY_TESTNET_PARAMETER_SET_VERSION ||
    payload.parameterSetVersion === SKYREY_TESTNET_PARAMETER_SET_VERSION_V3;
  if (
    payload.parameterSetVersion !== SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION &&
    payload.parameterSetVersion !== SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2 &&
    !testnetParameterSet
  ) {
    return { ok: false, code: 'UNAUTHORIZED_ISSUANCE' };
  }
  if (
    payload.version === EMIT_EPOCH_TX_VERSION_V3 &&
    payload.parameterSetVersion !== SKYREY_TESTNET_PARAMETER_SET_VERSION_V3
  ) {
    return { ok: false, code: 'UNAUTHORIZED_ISSUANCE' };
  }
  if (
    payload.version === EMIT_EPOCH_TX_VERSION_V2 &&
    payload.parameterSetVersion !== SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION_V2 &&
    !testnetParameterSet
  ) {
    return { ok: false, code: 'UNAUTHORIZED_ISSUANCE' };
  }
  if (
    payload.version === EMIT_EPOCH_TX_VERSION &&
    payload.parameterSetVersion !== SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION
  ) {
    return { ok: false, code: 'UNAUTHORIZED_ISSUANCE' };
  }
  if (
    payload.version !== EMIT_EPOCH_TX_VERSION &&
    payload.version !== EMIT_EPOCH_TX_VERSION_V2 &&
    payload.version !== EMIT_EPOCH_TX_VERSION_V3
  ) {
    return { ok: false, code: 'SCHEMA_INVALID' };
  }
  if (payload.version === EMIT_EPOCH_TX_VERSION_V3) {
    if (!payload.settlementRootDigest || payload.settlementRootDigest.length !== 32) {
      return { ok: false, code: 'SCHEMA_INVALID' };
    }
    if (!payload.voucherIssuanceManifestDigest || payload.voucherIssuanceManifestDigest.length !== 32) {
      return { ok: false, code: 'SCHEMA_INVALID' };
    }
    if (Buffer.from(payload.voucherIssuanceManifestDigest).every((byte) => byte === 0)) {
      return { ok: false, code: 'STATELESS_INVALID' };
    }
    if (payload.distribution.length !== 0) {
      return { ok: false, code: 'STATELESS_INVALID' };
    }
    const sentinel = blindVoucherDistributionRootSentinel();
    if (!Buffer.from(payload.distributionRoot).equals(sentinel)) {
      return { ok: false, code: 'STATELESS_INVALID' };
    }
    return { ok: true, encoded: encodeEmitEpochPayload(payload) };
  }
  if (payload.totalQuantity > SKYREY_EPOCH_CAP_DEVELOPMENT) {
    return { ok: false, code: 'UNAUTHORIZED_ISSUANCE' };
  }
  const seen = new Set<string>();
  let sum = 0n;
  for (const entry of payload.distribution) {
    try {
      validateAsciiEpochLabel(entry.recipient);
    } catch {
      return { ok: false, code: 'STATELESS_INVALID' };
    }
    if (!entry.recipient || entry.quantity <= 0n) {
      return { ok: false, code: 'STATELESS_INVALID' };
    }
    if (seen.has(entry.recipient)) {
      return { ok: false, code: 'STATELESS_INVALID' };
    }
    seen.add(entry.recipient);
    sum += entry.quantity;
  }
  if (sum !== payload.totalQuantity) {
    return { ok: false, code: 'SUPPLY_INCONSISTENCY' };
  }
  const root = distributionMerkleRoot(payload.distribution);
  if (!Buffer.from(payload.distributionRoot).equals(root)) {
    return { ok: false, code: 'STATELESS_INVALID' };
  }
  return { ok: true, encoded: encodeEmitEpochPayload(payload) };
}

export type SkyEmissionComputedEvent = {
  readonly type: 'SkyEmissionComputed';
  readonly schemaVersion: 1;
  readonly payload: {
    readonly emissionId: string;
    readonly epochId: string;
    readonly workUnitsMinor: string;
    readonly capMinor: string;
    readonly phiPpm: string;
    readonly emissionMinor: string;
    readonly inputDigests: readonly string[];
    readonly emissionDigest: string;
    readonly computedAtUtc: string;
  };
};

/** Matches `skyrey_network_allows_development_parameter_sets` in emit_epoch.rs. */
export function skyreyNetworkAllowsDevelopmentParameterSets(networkId: string): boolean {
  if (networkId.includes('mainnet') || networkId.includes('testnet')) {
    return false;
  }
  return (
    networkId.includes('local_dev') ||
    networkId.includes('development') ||
    networkId.includes('simulation')
  );
}

export function skyEmissionComputedEvent(input: {
  readonly epoch: bigint;
  readonly totalQuantity: bigint;
  readonly emissionRecordDigestHex: string;
  readonly distributionRootHex: string;
  readonly computedAtUtc: string;
}): SkyEmissionComputedEvent {
  return {
    type: 'SkyEmissionComputed',
    schemaVersion: 1,
    payload: {
      emissionId: `skyrey-epoch-${input.epoch.toString()}`,
      epochId: input.epoch.toString(),
      workUnitsMinor: '0',
      capMinor: SKYREY_EPOCH_CAP_DEVELOPMENT.toString(),
      phiPpm: '0',
      emissionMinor: input.totalQuantity.toString(),
      inputDigests: Object.freeze([input.emissionRecordDigestHex, input.distributionRootHex]),
      emissionDigest: input.emissionRecordDigestHex,
      computedAtUtc: input.computedAtUtc,
    },
  };
}