import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';

export type BeaconSourcePort = Readonly<{
  finalizedBlockHash(height: bigint): string;
}>;

export type EpochBeaconRecord = Readonly<{
  readonly epoch: string;
  readonly epochStartHeight: bigint;
  readonly sourceHeight: bigint;
  readonly finalizedBlockHash: string;
  readonly prevBeacon: string;
  readonly beaconDigest: string;
}>;

const ZERO_BEACON = '0'.repeat(64);

export function deriveEpochBeacon(input: {
  readonly epoch: string;
  readonly finalizedBlockHash: string;
  readonly prevBeacon: string;
}): string {
  const payload = Buffer.concat([
    encodeString(input.epoch),
    encodeString(input.finalizedBlockHash),
    encodeString(input.prevBeacon),
  ]);
  return civicDomainDigest('sunrey/civic/beacon/v1', payload);
}

export class EpochBeaconChain {
  private readonly records: EpochBeaconRecord[] = [];

  latest(): EpochBeaconRecord | undefined {
    return this.records[this.records.length - 1];
  }

  sealEpoch(input: {
    readonly epoch: string;
    readonly epochStartHeight: bigint;
    readonly lookbackBlocks: bigint;
    readonly source: BeaconSourcePort;
  }): EpochBeaconRecord {
    const sourceHeight = input.epochStartHeight - input.lookbackBlocks;
    if (sourceHeight < 0n) {
      throw new RangeError('beacon lookback exceeds epoch start height');
    }
    const finalizedBlockHash = input.source.finalizedBlockHash(sourceHeight);
    const prevBeacon = this.latest()?.beaconDigest ?? ZERO_BEACON;
    const beaconDigest = deriveEpochBeacon({ epoch: input.epoch, finalizedBlockHash, prevBeacon });
    const record: EpochBeaconRecord = Object.freeze({
      epoch: input.epoch,
      epochStartHeight: input.epochStartHeight,
      sourceHeight,
      finalizedBlockHash,
      prevBeacon,
      beaconDigest,
    });
    this.records.push(record);
    return record;
  }

  readonly history = (): readonly EpochBeaconRecord[] => Object.freeze([...this.records]);
}

export function fixtureBlockHash(height: bigint): string {
  return civicDomainDigest('sunrey/civic/beacon_fixture_block/v1', encodeString(height.toString()));
}

export function createFixtureBeaconSource(blockHashes?: ReadonlyMap<bigint, string>): BeaconSourcePort {
  return Object.freeze({
    finalizedBlockHash(height: bigint) {
      const mapped = blockHashes?.get(height);
      if (mapped) {
        return mapped;
      }
      return fixtureBlockHash(height);
    },
  });
}
/** Minimal JSON GET used by the chain beacon adapter; injected so tests never touch the network. */
export type ChainJsonGet = (path: string) => Promise<unknown>;

type ChainBlockJson = Readonly<{ height?: unknown; block_id?: unknown }>;

/**
 * Beacon source over the SunRey Chain node's public RPC (`GET /v1/chain/blocks/finalized` and
 * `GET /v1/chain/blocks/{height}`, served by crates/rpc/src/v1.rs → lib.rs block_by_height).
 * The requested height must be at or below the finalized height, and the block id must be a
 * 64-hex digest at exactly that height. Returns a synchronous port pinned to the fetched hash.
 */
export async function loadChainBeaconSource(input: Readonly<{
  readonly get: ChainJsonGet;
  readonly height: bigint;
}>): Promise<BeaconSourcePort> {
  const finalized = (await input.get('/v1/chain/blocks/finalized')) as ChainBlockJson;
  const finalizedHeight = BigInt(String(finalized.height ?? '-1'));
  if (input.height > finalizedHeight) {
    throw new Error(`beacon source height ${input.height} is not finalized (finalized=${finalizedHeight})`);
  }
  const block = (await input.get(`/v1/chain/blocks/${input.height.toString()}`)) as ChainBlockJson;
  if (BigInt(String(block.height ?? '-1')) !== input.height) {
    throw new Error('chain returned a block at a different height');
  }
  const blockId = String(block.block_id ?? '');
  if (!/^[0-9a-f]{64}$/u.test(blockId)) {
    throw new Error('chain block id must be 64 lowercase hex characters');
  }
  const pinnedHeight = input.height;
  return Object.freeze({
    finalizedBlockHash(height: bigint) {
      if (height !== pinnedHeight) {
        throw new Error(`chain beacon source was loaded for height ${pinnedHeight}, not ${height}`);
      }
      return blockId;
    },
  });
}
