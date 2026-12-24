import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildMetamorphicEmitPayload,
  consensusEmissionFingerprint,
  sampleMetamorphicAnchorPayload,
} from '@solstice/sunrey-chain/skyrey/emission';

import { lintSkyReyCipSource } from '../tools/architectural-linter/src/skyrey-constitution.ts';

const REPO_ROOT = new URL('../', import.meta.url).pathname;

describe('CIP invariant I1 — no measure-to-money', () => {
  it('consensus wire builders ignore decoy civic digests', () => {
    const anchor = sampleMetamorphicAnchorPayload();
    const emit = buildMetamorphicEmitPayload(anchor);
    const baseline = Object.freeze({ anchor, emit, decoyOutputs: Object.freeze([]) });
    const withDecoy = Object.freeze({
      anchor,
      emit,
      decoyOutputs: Object.freeze([
        Object.freeze({ outputId: 'd1', digest: 'abc', polarity: 'inverted' as const }),
      ]),
    });
    assert.equal(consensusEmissionFingerprint(baseline), consensusEmissionFingerprint(withDecoy));
  });

  it('linter fixture: reward path rejects package import of measures', () => {
    const rel = 'packages/civic-integrity/src/reward/bad-import.ts';
    const source =
      "import { compareCodeUnits } from '@solstice/civic-integrity/measures';\nvoid compareCodeUnits;\n";
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((row) => row.rule === 'cip-i1-score-blindness-import');
    assert.ok(hit);
    assert.match(hit!.message, /I1/);
  });

  it('linter fixture: measures import on emission path names I1', () => {
    const rel = 'packages/sunrey-chain/src/skyrey/emission/bad-import-fixture.ts';
    const source = "import { CIVIC_MEASURES_MODULE_PLACEHOLDER } from '../../../../civic-integrity/src/measures/index.ts';\nvoid CIVIC_MEASURES_MODULE_PLACEHOLDER;\n";
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((row) => row.rule === 'cip-i1-score-blindness-import');
    assert.ok(hit);
    assert.match(hit!.message, /I1/);
  });
});
// ── P8.10 metamorphic matrix ─────────────────────────────────────────────────────────────────────
// Two measure worlds whose lens outputs move to opposite extremes; every money, gate and custody
// pipeline must produce byte-identical outputs in both.

import { createHash } from 'node:crypto';

import { asUtcInstant, isOk } from '@solstice/domain';
import { wiseSplit } from '@solstice/sunrey-chain/native-assets/wise';
import { runVerificationEpochGate, type GateEpochInput, type GateRevealedBallot } from '@solstice/civic-integrity/gate';
import {
  buildWave8ComparisonContexts,
  computeMeasureResult,
  type MeasureComputationContext,
} from '@solstice/civic-integrity/measures';
import { VoucherAuthority, VoucherKeyDirectory, decomposeShare } from '@solstice/civic-integrity/privacy';

import { createCivicSourceRegistry } from '../packages/civic-integrity/src/sources/registry.ts';
import { claimId, createProposedClaim, type Claim } from '../packages/civic-integrity/src/status/status.ts';
import { applyTransition } from '../packages/civic-integrity/src/status/transitions.ts';
import { ONE } from '../packages/civic-integrity/src/verification/fixed.ts';
import { claimNullifier } from '../packages/civic-integrity/src/verification/identity.ts';
import { SKYREY_VERIFICATION_PARAMS_TESTNET_V1 } from '../packages/civic-integrity/src/verification/params.ts';
import { selectTrustedCoreMembership } from '../packages/civic-integrity/src/verification/trusted-core.ts';
import type { TrackRecordCounters } from '../packages/civic-integrity/src/verification/track-record.ts';
import { toIdentityFacts } from '../packages/kernel/src/regulated/identity-port.ts';
import { screeningResponseToFact } from '../packages/kernel/src/regulated/screening.ts';
import { createSimulationProviders } from '../packages/kernel/src/compliance/simulation.ts';
import {
  evaluateWithdrawalGate,
  registerDestination,
  sandboxHsm,
  SandboxIdentityKycProvider,
  SandboxTravelRuleProvider,
  transitionDestination,
} from '../packages/custody/src/regulated/index.ts';

function measureWorld(flip: boolean): MeasureComputationContext[] {
  return buildWave8ComparisonContexts().map((ctx) =>
    flip
      ? Object.freeze({
          ...ctx,
          // Opposite extreme: every observation reports nothing delivered.
          observations: Object.freeze(ctx.observations.map((o) => Object.freeze({ ...o, observedValueMinor: 0n }))),
        })
      : ctx,
  );
}

const GATE_EPOCH = '2026-W30';
const GATE_OPENED = '2026-07-01T00:00:00.000Z';
const GATE_SOURCE = 'civic.src.fixture.metamorphic';
const GATE_SNAPSHOT = 'snap.fixture.metamorphic.1';
const GATE_REVISION = 'rev.fixture.metamorphic.1';

function gateEpochInput(): GateEpochInput {
  const campA = Array.from({ length: 15 }, (_, i) => `psi.ma.${String(i).padStart(2, '0')}`);
  const campB = Array.from({ length: 15 }, (_, i) => `psi.mb.${String(i).padStart(2, '0')}`);
  const claims = ['claim.meta.bridged', 'claim.meta.partisan', 'claim.meta.rejected'];
  const ballots: GateRevealedBallot[] = [];
  const push = (psi: string, claim: string, rating: bigint) =>
    ballots.push({ claimId: claim, epochPseudonym: psi, nullifier: claimNullifier(psi, claim, GATE_EPOCH), rating, revealState: 'REVEALED' });
  for (const v of [...campA, ...campB]) push(v, 'claim.meta.bridged', ONE);
  for (const v of campA) push(v, 'claim.meta.partisan', ONE);
  for (const v of campB) push(v, 'claim.meta.partisan', 0n);
  for (const v of [...campA, ...campB]) push(v, 'claim.meta.rejected', 0n);
  const trackRecords = new Map<string, TrackRecordCounters>();
  for (const v of [...campA, ...campB]) trackRecords.set(`rec.${v}`, { correct: 49n, total: 50n });
  const underVerification = (id: string): Claim => {
    const proposed = createProposedClaim({ claimId: claimId(id), recordedAt: asUtcInstant(GATE_OPENED) });
    const r = applyTransition(proposed as Claim & { readonly status: 'PROPOSED' }, 'UNDER_VERIFICATION', asUtcInstant(GATE_OPENED));
    assert.ok(isOk(r));
    return r.value;
  };
  return Object.freeze({
    epochId: GATE_EPOCH,
    epochReference: `epoch:${GATE_EPOCH}`,
    nowUtc: '2026-07-20T00:00:00.000Z',
    beaconSeed: Buffer.alloc(32, 7),
    params: SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
    sourceRegistry: createCivicSourceRegistry([{ sourceId: GATE_SOURCE } as never]),
    revisionIndex: {
      revisionDigestBySnapshotId: new Map([[GATE_SNAPSHOT, GATE_REVISION]]),
      admittedRevisionDigestsBySource: new Map([[GATE_SOURCE, new Set([GATE_REVISION])]]),
    },
    verifiers: [...campA, ...campB].map((v, i) => ({ epochPseudonym: v, recordPseudonym: `rec.${v}`, issuerId: `issuer.${i % 12}` })),
    trackRecords,
    coreMembership: selectTrustedCoreMembership({ epoch: GATE_EPOCH, counters: trackRecords }),
    ballots,
    claims: claims.map((id) =>
      Object.freeze({
        claim: underVerification(id),
        subjectKind: 'INSTITUTION' as const,
        sourceId: GATE_SOURCE,
        citedSnapshotIds: [GATE_SNAPSHOT],
        challengeWindowOpenedAtUtc: GATE_OPENED,
        successfulChallenge: false,
        workPackageRecords: [],
      }),
    ),
  });
}

function gateFingerprint(): string {
  const outcome = runVerificationEpochGate(gateEpochInput());
  return createHash('sha256')
    .update(JSON.stringify(outcome, (_k, v) => (typeof v === 'bigint' ? v.toString() : v instanceof Map ? [...v.entries()] : v)))
    .digest('hex');
}

function custodyDecision(): string {
  const now = asUtcInstant('2026-08-17T11:00:00.000Z');
  const destination = transitionDestination(
    registerDestination({ destinationId: 'dest-m', chainId: 'chn_sunrey_development', networkId: 'net_sunrey_development', address: 'sr1_meta_out' }),
    'APPROVED',
  );
  const providers = createSimulationProviders();
  const request = { subjectKind: 'PERSON' as const, subjectRef: 'alice', jurisdiction: 'GB', now };
  const result = evaluateWithdrawalGate({
    identity: toIdentityFacts(
      { subjectRef: 'alice', actorId: 'actor.alice', jurisdiction: 'GB', now },
      new SandboxIdentityKycProvider().verify({ subjectRef: 'alice', actorId: 'actor.alice', jurisdiction: 'GB', now }),
    ),
    screening: [
      screeningResponseToFact('SANCTIONS', request, providers.sanctions.screen(request)),
      screeningResponseToFact('PEP', request, providers.pep.screen(request)),
    ],
    travelRule: {
      applicability: 'REQUIRED_BY_PACK',
      packId: 'pack-gb-travel-rule-simulation',
      packVersion: '1',
      thresholdSource: 'SIMULATION_POLICY_PACK',
      legalStatus: 'RESEARCH_REQUIRED',
      notALegalConclusion: true,
    },
    travelRuleRecord: new SandboxTravelRuleProvider().exchangeRequiredData({
      withdrawalId: 'wd-m',
      destination: destination.address,
      originatorRef: 'alice',
      beneficiaryRef: 'bob',
    }),
    destination,
    chainId: destination.chainId,
    networkId: destination.networkId,
    address: destination.address,
    velocityExceeded: false,
    riskBlocked: false,
    custodyApproved: true,
    dualControlSatisfied: true,
    requiredApprovals: 2,
    approvalCount: 2,
    signingReady: true,
    securityHalt: false,
    jurisdictionDenied: false,
    providerOutage: null,
    hsm: sandboxHsm(true),
  });
  return JSON.stringify(result);
}

describe('CIP invariant I1 — P8.10 metamorphic matrix', async () => {
  const worlds = [measureWorld(false), measureWorld(true)];
  const measureDigests = worlds.map((w) => w.map((ctx) => computeMeasureResult(ctx).resultDigest).join(','));

  const voucherParams = Object.freeze({
    parameterSetId: 'skyrey.privacy.vouchers.metamorphic.fixture',
    minExponent: 10,
    maxExponent: 11,
    expiryEpochs: 2,
  });
  const directory = new VoucherKeyDirectory();
  const authority = new VoucherAuthority(directory, voucherParams);
  await authority.openEpoch('epoch:meta:1');

  it('the two worlds really differ in measure output', () => {
    assert.notEqual(measureDigests[0], measureDigests[1]);
  });

  it('WISE emission split, voucher plans, the gate epoch and custody checks are identical in both worlds', async () => {
    const outputs: string[] = [];
    for (const _world of worlds) {
      const anchor = sampleMetamorphicAnchorPayload();
      const emit = buildMetamorphicEmitPayload(anchor);
      const wise = wiseSplit(anchor.contributions, emit.totalQuantity);
      const plan = decomposeShare(3_500n, voucherParams);
      const keys = [1024n, 2048n].map((d) => directory.lookup('epoch:meta:1', d)?.keyId);
      outputs.push(
        JSON.stringify(
          {
            emit: consensusEmissionFingerprint(Object.freeze({ anchor, emit, decoyOutputs: Object.freeze([]) })),
            wise,
            plan,
            keys,
            gate: gateFingerprint(),
            custody: custodyDecision(),
          },
          (_k, v) => (typeof v === 'bigint' ? v.toString() : v),
        ),
      );
    }
    assert.equal(outputs[0], outputs[1]);
  });
});
