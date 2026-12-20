/**
 * Per-epoch SkyRey supply reports (mirrors Rust `skyrey_supply_report`).
 */

import { SKYREY_EPOCH_CAP_DEVELOPMENT } from '../native-assets/emit-epoch.ts';
import {
  isSkyreyTestnetEmissionParameterSet,
  skyreyTestnetCumulativeCapsThrough,
  skyreyTestnetEpochCap,
} from '../native-assets/skyrey-emission-schedule.ts';
import type { SkyReyBurnClass } from './types.ts';

export const SKYREY_PROTOCOL_SINK_ACCOUNT = 'skyrey.protocol.sink' as const;

export type SkyReyBurnLedgerRecord = {
  readonly recordId: string;
  readonly holder: string;
  readonly quantity: bigint;
  readonly height: bigint;
  readonly burnCategory: SkyReyBurnClass;
  readonly emissionEpoch: bigint;
};

export type SkyReyEpochAggregate = {
  emitted: bigint;
  burnedHolder: bigint;
  burnedReversal: bigint;
  burnedProtocolSink: bigint;
  held: bigint;
  released: bigint;
  circulating: bigint;
};

export type SkyReyEpochIssuance = {
  readonly epoch: bigint;
  readonly totalQuantity: bigint;
  readonly height: bigint;
  readonly parameterSetVersion: string;
};

export type SkyReyEpochSupplyReport = {
  readonly epoch: string;
  readonly epochCap: string;
  readonly parameterSetVersion: string;
  readonly emitted: string;
  readonly burnedHolder: string;
  readonly burnedReversal: string;
  readonly burnedProtocolSink: string;
  readonly held: string;
  readonly released: string;
  readonly circulating: string;
  readonly cumulativeCapHeadroom: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type SkyReyLedgerSupplyView = {
  readonly issued: bigint;
  readonly burned: bigint;
  readonly circulating: bigint;
  readonly locked: bigint;
};

export function recordSkyReyBurn(
  aggregates: Map<bigint, SkyReyEpochAggregate>,
  epoch: bigint,
  burnCategory: SkyReyBurnClass,
  quantity: bigint,
): void {
  if (epoch <= 0n) {
    return;
  }
  const row = aggregates.get(epoch) ?? emptyAggregate();
  if (burnCategory === 'HOLDER_BURN') {
    row.burnedHolder += quantity;
  } else if (burnCategory === 'REVERSAL') {
    row.burnedReversal += quantity;
  } else {
    row.burnedProtocolSink += quantity;
  }
  aggregates.set(epoch, row);
}

export function finalizeSkyReyEpochEmission(
  aggregates: Map<bigint, SkyReyEpochAggregate>,
  epoch: bigint,
  emitted: bigint,
  supply: SkyReyLedgerSupplyView,
): void {
  aggregates.set(epoch, {
    emitted,
    released: emitted,
    held: supply.locked,
    circulating: supply.circulating,
    burnedHolder: 0n,
    burnedReversal: 0n,
    burnedProtocolSink: 0n,
  });
}

export function buildSkyReyEpochSupplyReports(input: {
  readonly issuances: readonly SkyReyEpochIssuance[];
  readonly aggregates: ReadonlyMap<bigint, SkyReyEpochAggregate>;
}): readonly SkyReyEpochSupplyReport[] {
  const epochs = [...input.issuances].sort((a, b) => (a.epoch < b.epoch ? -1 : 1));
  let cumulativeEmitted = 0n;
  return epochs.map((issuance) => {
    cumulativeEmitted += issuance.totalQuantity;
    const aggregate = input.aggregates.get(issuance.epoch) ?? {
      emitted: issuance.totalQuantity,
      released: issuance.totalQuantity,
      held: 0n,
      circulating: 0n,
      burnedHolder: 0n,
      burnedReversal: 0n,
      burnedProtocolSink: 0n,
    };
    const cumulativeCapMax = isSkyreyTestnetEmissionParameterSet(issuance.parameterSetVersion)
      ? skyreyTestnetCumulativeCapsThrough(issuance.parameterSetVersion, issuance.epoch)
      : SKYREY_EPOCH_CAP_DEVELOPMENT * issuance.epoch;
    const cumulativeCapHeadroom = cumulativeCapMax - cumulativeEmitted;
    const epochCap = isSkyreyTestnetEmissionParameterSet(issuance.parameterSetVersion)
      ? skyreyTestnetEpochCap(issuance.parameterSetVersion, issuance.epoch)
      : SKYREY_EPOCH_CAP_DEVELOPMENT;
    return Object.freeze({
      epoch: issuance.epoch.toString(),
      epochCap: epochCap.toString(),
      parameterSetVersion: issuance.parameterSetVersion,
      emitted: issuance.totalQuantity.toString(),
      burnedHolder: aggregate.burnedHolder.toString(),
      burnedReversal: aggregate.burnedReversal.toString(),
      burnedProtocolSink: aggregate.burnedProtocolSink.toString(),
      held: aggregate.held.toString(),
      released: aggregate.released.toString(),
      circulating: aggregate.circulating.toString(),
      cumulativeCapHeadroom: cumulativeCapHeadroom.toString(),
      legalReviewState: 'RESEARCH_REQUIRED' as const,
    });
  });
}

export function sumSkyReyBurnCategories(
  reports: readonly SkyReyEpochSupplyReport[],
): { holder: bigint; reversal: bigint; protocolSink: bigint } {
  let holder = 0n;
  let reversal = 0n;
  let protocolSink = 0n;
  for (const row of reports) {
    holder += BigInt(row.burnedHolder);
    reversal += BigInt(row.burnedReversal);
    protocolSink += BigInt(row.burnedProtocolSink);
  }
  return { holder, reversal, protocolSink };
}

function emptyAggregate(): SkyReyEpochAggregate {
  return {
    emitted: 0n,
    burnedHolder: 0n,
    burnedReversal: 0n,
    burnedProtocolSink: 0n,
    held: 0n,
    released: 0n,
    circulating: 0n,
  };
}