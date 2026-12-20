/**
 * CIP I1 metamorphic harness on consensus builders (settlement anchor + EMIT_EPOCH v2 testnet.v3).
 * Decoy civic outputs are never passed into encoders or WISE (validators never see them).
 */

import { createHash } from 'node:crypto';

import {
  distributionMerkleRoot,
  EMIT_EPOCH_TX_VERSION_V2,
  encodeEmitEpochPayload,
  type DistributionEntry,
  type EmitEpochPayload,
} from '../../native-assets/emit-epoch.ts';
import {
  SKYREY_TESTNET_EMISSION_PARAMS_V3,
  wiseEmissionTotal,
  wiseParameterSetForEpoch,
  wiseSplit,
  workMinorToWQ32,
} from '../../native-assets/wise.ts';
import { domainPayload, encodeBytes, encodeString } from '../../validators/canonical.ts';
import {
  encodeSkyReySettlementAnchorPayload,
  type SkyReySettlementAnchorPayload,
} from '../settlement/skyrey-settlement-anchor.ts';
import type { DecoyCivicOutput } from './metamorphic.ts';

const LEDGER_STORE_KEY = Buffer.from('native-ledger-v1', 'utf8');
const NS_ASSET = Buffer.from('ast/', 'utf8');
const DOMAIN_LEAF = 'sunrey.state.leaf.v1';
const DOMAIN_MERKLE = 'sunrey.merkle.v1';
const DOMAIN_STATE_ROOT = 'sunrey.state.root.v1';

function domainHash(domain: string, payload: Buffer): Buffer {
  return createHash('sha256').update(domainPayload(domain, payload)).digest();
}

function merkleRoot(domain: string, leaves: Buffer[]): Buffer {
  if (leaves.length === 0) {
    return domainHash(domain, Buffer.alloc(0));
  }
  let layer = leaves;
  while (layer.length > 1) {
    if (layer.length % 2 === 1) {
      layer = [...layer, layer[layer.length - 1]!];
    }
    const next: Buffer[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      next.push(domainHash(DOMAIN_MERKLE, Buffer.concat([layer[i]!, layer[i + 1]!])));
    }
    layer = next;
  }
  return layer[0]!;
}

/** Mirrors `ObjectStore::app_hash` when only the native asset ledger entry is present. */
export function nativeAssetLedgerStateRootHex(canonicalLedgerBytes: Buffer): string {
  const key = Buffer.concat([NS_ASSET, LEDGER_STORE_KEY]);
  const leafPayload = Buffer.concat([encodeBytes(key), encodeBytes(canonicalLedgerBytes)]);
  const leaf = domainHash(DOMAIN_LEAF, leafPayload);
  return merkleRoot(DOMAIN_STATE_ROOT, [leaf]).toString('hex');
}

export type ConsensusMetamorphicContext = {
  readonly anchor: SkyReySettlementAnchorPayload;
  readonly emit: EmitEpochPayload;
  readonly decoyOutputs: readonly DecoyCivicOutput[];
};

export function sampleMetamorphicAnchorPayload(): SkyReySettlementAnchorPayload {
  return Object.freeze({
    settlementEpoch: 1n,
    settlementId: 'civic.settlement.metamorphic.001',
    recordedAtUtc: '2026-12-20T12:00:00.000Z',
    emissionRecordDigest: new Uint8Array(32).fill(0x22),
    parameterSetVersion: SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion,
    contributions: Object.freeze([
      Object.freeze({ epochPseudonym: 'ver.epo.pseudonym.alpha', deltaRMinor: 600_000n }),
      Object.freeze({ epochPseudonym: 'ver.epo.pseudonym.beta', deltaRMinor: 400_000n }),
    ]),
    mappings: Object.freeze([
      Object.freeze({
        epochPseudonym: 'ver.epo.pseudonym.alpha',
        testnetAddress: 'tn1_addr_alice',
      }),
      Object.freeze({
        epochPseudonym: 'ver.epo.pseudonym.beta',
        testnetAddress: 'tn1_addr_bob',
      }),
    ]),
  });
}

export function buildMetamorphicEmitPayload(anchor: SkyReySettlementAnchorPayload): EmitEpochPayload {
  let wQ32 = 0n;
  for (const row of anchor.contributions) {
    wQ32 += workMinorToWQ32(row.deltaRMinor);
  }
  const epochParams = wiseParameterSetForEpoch(
    anchor.parameterSetVersion,
    anchor.settlementEpoch,
  );
  const emissionTotal = wiseEmissionTotal(wQ32, epochParams);
  const shares = wiseSplit(anchor.contributions, emissionTotal);
  const byAddress = new Map<string, bigint>();
  for (const share of shares) {
    const mapped = anchor.mappings.find((m) => m.epochPseudonym === share.epochPseudonym);
    if (!mapped) {
      throw new TypeError('missing pseudonym mapping');
    }
    byAddress.set(mapped.testnetAddress, (byAddress.get(mapped.testnetAddress) ?? 0n) + share.quantity);
  }
  const distribution: DistributionEntry[] = [...byAddress.entries()]
    .map(([recipient, quantity]) => Object.freeze({ recipient, quantity }))
    .sort((a, b) => (a.recipient < b.recipient ? -1 : a.recipient > b.recipient ? 1 : 0));
  const distributionRoot = distributionMerkleRoot(distribution);
  return Object.freeze({
    version: EMIT_EPOCH_TX_VERSION_V2,
    assetId: 'SKYREY_COIN',
    epoch: anchor.settlementEpoch,
    settlementRootDigest: new Uint8Array(32).fill(0x01),
    emissionRecordDigest: anchor.emissionRecordDigest,
    totalQuantity: emissionTotal,
    distributionRoot,
    distribution: Object.freeze(distribution),
    contributions: anchor.contributions,
    parameterSetVersion: anchor.parameterSetVersion,
  });
}

/**
 * Fingerprint of consensus-facing wire bytes. `decoyOutputs` intentionally unused (I1).
 */
export function consensusEmissionFingerprint(context: ConsensusMetamorphicContext): string {
  const _unused = context.decoyOutputs;
  void _unused;
  const anchorWire = encodeSkyReySettlementAnchorPayload(context.anchor);
  const emitWire = encodeEmitEpochPayload(context.emit);
  return createHash('sha256')
    .update(Buffer.concat([anchorWire, emitWire]))
    .digest('hex');
}