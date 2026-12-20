import type { CivicSettlementRootPayload } from './civic-settlement-root.ts';
import type { EmissionComputation } from './emission-computation.ts';
import type { EmitEpochV2Payload } from './emit-epoch-v2.ts';
import type { SettledWork } from './settled-work.ts';

const DIGEST_32 = new Uint8Array(32);

const baseSettled = (): SettledWork =>
  Object.freeze({
    epochId: 'epoch-1',
    settlementRootDigest: DIGEST_32,
    claims: Object.freeze([
      Object.freeze({
        claimId: 'claim-a',
        verifiers: Object.freeze([
          Object.freeze({ verifierPseudonym: 'ver-a', workMinor: 1000n }),
          Object.freeze({ verifierPseudonym: 'ver-b', workMinor: 3000n }),
        ]),
      }),
    ]),
  });

/** Compile-time I1: emission structs reject forbidden field names. */
function _i1ForbiddenFieldsRejectAtCompileTime(): void {
  const settled = baseSettled();

  // @ts-expect-error CIP I1 forbids score-like fields on SettledWork
  const badSettled: SettledWork = { ...settled, institutionScore: '1' };

  const computation: EmissionComputation = Object.freeze({
    epochId: 'epoch-1',
    workUnitsMinor: 4000n,
    capMinor: 1_000_000n,
    phiPpm: 500_000n,
    emissionMinor: 2_000_000n,
    shares: Object.freeze([]),
  });

  // @ts-expect-error CIP I1 forbids measure fields on EmissionComputation
  const badComputation: EmissionComputation = { ...computation, civicMeasure: 1n };

  const settlement: CivicSettlementRootPayload = Object.freeze({
    tag: 'CivicSettlementRootV1',
    settlementId: 'settle-1',
    epochId: 'epoch-1',
    emissionRootDigest: DIGEST_32,
    distributionRootDigest: DIGEST_32,
    workUnitsMinor: 4000n,
    recordedAtUtc: '2026-01-01T00:00:00.000Z',
  });

  // @ts-expect-error CIP I1 forbids lens fields on CivicSettlementRootPayload
  const badSettlement: CivicSettlementRootPayload = { ...settlement, lensOutput: 'x' };

  const emitV2: EmitEpochV2Payload = Object.freeze({
    version: 2,
    assetId: 'SKYREY_COIN',
    epoch: 1n,
    emissionRecordDigest: DIGEST_32,
    civicSettlementRootDigest: DIGEST_32,
    totalQuantity: 2_000_000n,
    distributionRoot: DIGEST_32,
    parameterSetVersion: 'skyrey.emission.params.development.v1',
  });

  // @ts-expect-error CIP I1 forbids rank fields on EmitEpochV2Payload
  const badEmit: EmitEpochV2Payload = { ...emitV2, countryRank: 1 };

  void badSettled;
  void badComputation;
  void badSettlement;
  void badEmit;
}

void _i1ForbiddenFieldsRejectAtCompileTime;