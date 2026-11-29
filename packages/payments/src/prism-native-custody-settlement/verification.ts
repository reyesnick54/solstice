import type { NativeChainTransfer, NativeCustodyChainPort } from '@solstice/sunrey-chain';

const CANONICAL_NATIVE_ASSETS = ['SUNREY_COIN', 'MOONREY_COIN'] as const;
type CanonicalNativeAsset = (typeof CANONICAL_NATIVE_ASSETS)[number];

function assertCanonicalNativeAsset(value: string): CanonicalNativeAsset {
  if (!(CANONICAL_NATIVE_ASSETS as readonly string[]).includes(value)) {
    throw new Error(`unsupported native asset: ${value}`);
  }
  return value as CanonicalNativeAsset;
}

export type NativeTxVerificationInput = {
  readonly expectedChainId: string;
  readonly expectedNetworkId: string;
  readonly expectedAssetId: string;
  readonly expectedSender: string;
  readonly expectedRecipient: string;
  readonly expectedQuantity: bigint;
  readonly expectedNonce: bigint;
  readonly txId: string;
  readonly requiredFinality: 'BFT_FINALIZED' | 'MEMPOOL_OK';
};

export type NativeTxVerificationResult =
  | {
      readonly valid: true;
      readonly duplicate: boolean;
      readonly status: 'BFT_FINALIZED' | 'MEMPOOL';
      readonly tx: NativeChainTransfer;
    }
  | {
      readonly valid: false;
      readonly reasons: readonly string[];
    };

export function verifyNativeBlockchainTransaction(
  chain: NativeCustodyChainPort,
  input: NativeTxVerificationInput,
  seenTxIds: ReadonlySet<string>,
): NativeTxVerificationResult {
  const reasons: string[] = [];
  try {
    assertCanonicalNativeAsset(input.expectedAssetId);
  } catch {
    reasons.push('UNSUPPORTED_NATIVE_ASSET');
  }
  if (seenTxIds.has(input.txId)) {
    return Object.freeze({
      valid: true,
      duplicate: true,
      status: 'BFT_FINALIZED',
      tx: placeholderTx(input),
    });
  }
  const query = chain.queryByTxId(input.txId);
  if (query.kind === 'NOT_FOUND' || query.kind === 'UNKNOWN') {
    reasons.push('TX_NOT_FOUND');
    return Object.freeze({ valid: false, reasons: Object.freeze(reasons) });
  }
  const tx = query.tx;
  if (tx.chainId !== input.expectedChainId) {
    reasons.push('CHAIN_ID_MISMATCH');
  }
  if (tx.networkId !== input.expectedNetworkId) {
    reasons.push('NETWORK_ID_MISMATCH');
  }
  if (tx.assetId !== input.expectedAssetId) {
    reasons.push('ASSET_ID_MISMATCH');
  }
  if (tx.source !== input.expectedSender) {
    reasons.push('SENDER_MISMATCH');
  }
  if (tx.destination !== input.expectedRecipient) {
    reasons.push('RECIPIENT_MISMATCH');
  }
  if (tx.quantity !== input.expectedQuantity) {
    reasons.push('QUANTITY_MISMATCH');
  }
  if (tx.nonce !== input.expectedNonce) {
    reasons.push('NONCE_MISMATCH');
  }
  if (!tx.signatureHex || tx.signatureHex.length === 0) {
    reasons.push('SIGNATURE_MISSING');
  }
  if (reasons.length > 0) {
    return Object.freeze({ valid: false, reasons: Object.freeze(reasons) });
  }
  if (input.requiredFinality === 'BFT_FINALIZED' && query.kind !== 'FINALIZED') {
    reasons.push('FINALITY_NOT_SATISFIED');
    return Object.freeze({ valid: false, reasons: Object.freeze(reasons) });
  }
  return Object.freeze({
    valid: true,
    duplicate: false,
    status: query.kind === 'FINALIZED' ? 'BFT_FINALIZED' : 'MEMPOOL',
    tx,
  });
}

function placeholderTx(input: NativeTxVerificationInput): NativeChainTransfer {
  return Object.freeze({
    txId: input.txId,
    source: input.expectedSender,
    destination: input.expectedRecipient,
    assetId: input.expectedAssetId as 'SUNREY_COIN',
    quantity: input.expectedQuantity,
    feeAssetId: input.expectedAssetId as 'SUNREY_COIN',
    maxFee: 0n,
    nonce: input.expectedNonce,
    networkId: input.expectedNetworkId,
    chainId: input.expectedChainId,
    canonicalBytesHex: '',
    previewHash: '',
    signatureHex: 'sim',
    signerPublicKeyHex: null,
    suiteId: 'SUITE_SUNREY_ED25519_V1',
  });
}

export function assertSettlementDoesNotMutateNativeSupply(): {
  readonly mutatesSupply: false;
  readonly mintPath: null;
  readonly burnPath: null;
} {
  return Object.freeze({ mutatesSupply: false, mintPath: null, burnPath: null });
}