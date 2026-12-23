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