/**
 * Wave 11 / P11.4 — SkyRey performance suite, run through `scripts/sunrey-bench.mjs skyrey`.
 *
 * Synthetic workloads come from deterministic generators (seeded labels, no real data). Each target
 * has a full-scale size and an engineering time budget on the CI reference runner; PERF_SMOKE runs
 * every workload at 2% of full scale with a generous budget (×20 of the scaled target), PERF_FULL
 * runs full scale against the target itself. These are engineering targets, not promises to
 * customers. Outputs are digested so an optimisation can be shown to leave results byte-identical.
 *
 * Targets the suite does not yet drive are listed with status NOT_MEASURED and the reason.
 */

import { createCipheriv, createHash } from 'node:crypto';

import { asUtcInstant } from '@solstice/domain';
import { shamirCombineGf256, shamirSplitGf256 } from '@solstice/security';
import { SeededRng } from '@solstice/sunrey-chain/assurance';
import { wiseSplit } from '@solstice/sunrey-chain/native-assets/wise';

import { digestCipApiEnvelope } from '../api/envelope.ts';
import { computeClaimEngineBatchRoot } from '../claim-engine/replay.ts';
import { buildSimulationCivicEventLog } from '../integrity-read/event-log-fixture.ts';
import { exportManifestDigest, exportRecordDigest } from '../integrity-read/export.ts';
import { loadIntegrityFixtureCatalog } from '../integrity-read/fixture-catalog.ts';
import { buildAssignments, type AssignableClaim } from '../verification/assignment.ts';
import { rebuildAsOfFromLines } from '../verifiers/index.ts';
import { stableAssuranceJson } from './canonical-json.ts';

export const SKYREY_PERFORMANCE_REPORT_SCHEMA = 'sunrey.skyrey.performance_report.v1' as const;
export type SkyreyPerfProfile = 'PERF_SMOKE' | 'PERF_FULL';

/** Fraction of full scale each profile runs, and the budget multiplier against the scaled target. */
export const SKYREY_PERF_PROFILES = Object.freeze({
  PERF_SMOKE: Object.freeze({ scale: 0.02, budgetMargin: 20 }),
  PERF_FULL: Object.freeze({ scale: 1, budgetMargin: 1 }),
});

export type SkyreyPerfTarget = Readonly<{
  readonly targetId: string;
  readonly description: string;
  /** Full-scale operation count (records, claims, pseudonyms, bytes …). */
  readonly fullScaleOperations: number;
  /** Engineering budget at full scale, in milliseconds. */
  readonly fullScaleBudgetMs: number;
  readonly status: 'MEASURED' | 'NOT_MEASURED';
  readonly notMeasuredReason?: string;
}>;

/** The P11.4 targets. Values match docs/assurance/skyrey-performance-targets.json (checked by tests). */
export const SKYREY_PERF_TARGETS: readonly SkyreyPerfTarget[] = Object.freeze([
  Object.freeze({
    targetId: 'claim_engine_batch',
    description: 'Claim Engine: batch root over 5,000 proposal records (leaf digests + sorted-leaf Merkle root), one core',
    fullScaleOperations: 5_000,
    fullScaleBudgetMs: 60_000,
    status: 'MEASURED',
  }),
  Object.freeze({
    targetId: 'verification_assignment',
    description: 'Verification epoch: assignment of 2,000 claims across 5,000 verifiers, 7 per claim, with assignments root',
    fullScaleOperations: 2_000,
    fullScaleBudgetMs: 120_000,
    status: 'MEASURED',
  }),
  Object.freeze({
    targetId: 'export_rebuild_as_of',
    description: 'As-of export and rebuildAsOf of 1,000,000 records (record digests, manifest digest, graph rebuild)',
    fullScaleOperations: 1_000_000,
    fullScaleBudgetMs: 900_000,
    status: 'MEASURED',
  }),
  Object.freeze({
    targetId: 'wise_split',
    description: 'WISE split of one epoch emission across 100,000 pseudonyms',
    fullScaleOperations: 100_000,
    fullScaleBudgetMs: 5_000,
    status: 'MEASURED',
  }),
  Object.freeze({
    targetId: 'event_stream_replay',
    description: '1,000 SSE clients each replaying the event log from sequence 0 with envelope digest checks',
    fullScaleOperations: 1_000,
    fullScaleBudgetMs: 60_000,
    status: 'MEASURED',
  }),
  Object.freeze({
    targetId: 'testimony_seal_split',
    description: 'Testimony: AES-256-GCM seal of a 1 MiB testimony and 3-of-5 Shamir split of its data key',
    fullScaleOperations: 1,
    fullScaleBudgetMs: 200,
    status: 'MEASURED',
  }),
  Object.freeze({
    targetId: 'testimony_key_recombination',
    description: 'Simulated quorum: 3-of-5 data-key recombination for 10,000 testimonies (key path only)',
    fullScaleOperations: 10_000,
    fullScaleBudgetMs: 300_000,
    status: 'MEASURED',
  }),
  Object.freeze({
    targetId: 'measures_bayesian_lens',
    description: 'Measures: 500 subjects × 12 domains under the Bayesian lens with 256 draws',
    fullScaleOperations: 6_000,
    fullScaleBudgetMs: 600_000,
    status: 'NOT_MEASURED',
    notMeasuredReason: 'needs a synthetic 500-subject measure store generator; the Wave 8 fixtures hold three subjects',
  }),
  Object.freeze({
    targetId: 'integrity_api_load',
    description: 'Integrity API: p95 < 150 ms, p99 < 400 ms at 200 req/s of mixed reads over 1,000,000 graph records',
    fullScaleOperations: 200,
    fullScaleBudgetMs: 400,
    status: 'NOT_MEASURED',
    notMeasuredReason: 'needs a 1,000,000-record integrity read store; the read handlers serve the fixture catalog only',
  }),
]);

export type SkyreyPerfTargetResult = Readonly<{
  readonly targetId: string;
  readonly status: 'MEASURED' | 'NOT_MEASURED';
  readonly operations: number;
  readonly budgetMs: number | null;
  /** Digest of the workload's output; equal across runs and across optimisations. */
  readonly outputDigest: string | null;
  readonly notMeasuredReason?: string;
}>;

export type SkyreyPerformanceReportV1 = Readonly<{
  readonly schema: typeof SKYREY_PERFORMANCE_REPORT_SCHEMA;
  readonly profile: SkyreyPerfProfile;
  readonly productionSlaClaimed: false;
  readonly targets: readonly SkyreyPerfTargetResult[];
  readonly reportDigest: string;
  /** Wall-clock values; excluded from reportDigest. */
  readonly runMetadata: Readonly<{
    readonly durationsMs: Readonly<Record<string, number>>;
    readonly withinBudget: Readonly<Record<string, boolean>>;
    readonly peakRssMiB: number;
    readonly node: string;
  }>;
}>;

function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function nowMs(): number {
  return Number(process.hrtime.bigint() / 1_000_000n);
}

// ───────────────────────────── Workloads ─────────────────────────────

async function claimEngineBatch(n: number): Promise<string> {
  const catalog = await loadIntegrityFixtureCatalog();
  const template = catalog.claimPipeline.records[0]!;
  const records = Array.from({ length: n }, (_, i) =>
    Object.freeze({ ...template, recordId: `${template.recordId}.perf.${i}`, recordDigest: sha256Hex(`perf-record-${i}`) }),
  );
  const { batchRoot } = computeClaimEngineBatchRoot('cip.claim_engine.perf.batch', records);
  return batchRoot;
}

function verificationAssignment(claimsCount: number): string {
  const verifiers = Math.max(7, Math.round(claimsCount * 2.5));
  const epoch = 'perf-epoch';
  const claims: AssignableClaim[] = Array.from({ length: claimsCount }, (_, i) =>
    Object.freeze({ claimId: `claim.perf.${String(i).padStart(6, '0')}`, claimKind: 'FACT', subjectId: `subject.${i % 97}`, languages: ['en'] }),
  );
  const registry = Array.from({ length: verifiers }, (_, i) =>
    Object.freeze({
      sequence: i,
      epochId: epoch,
      epochPseudonym: sha256Hex(`perf-psi-${i}`),
      recordPseudonym: `rp.perf.${i}`,
      issuerId: `issuer.${i % 12}`,
      tier: 'BASIC' as const,
      credentialDigest: sha256Hex(`perf-cred-${i}`),
      subjectConflictIds: Object.freeze([]),
      languages: Object.freeze(['en']),
      registeredAtUtc: asUtcInstant('2026-05-01T00:00:00.000Z'),
      registrationDigest: sha256Hex(`perf-reg-${i}`),
    }),
  );
  const record = buildAssignments({ epoch, beaconDigest: '11'.repeat(32), k: 7, claims, registry });
  return record.assignmentsRootDigest;
}

function perfExportNode(i: number) {
  return {
    nodeId: `ceg.subject.perf.${i}`,
    kind: 'SUBJECT',
    version: '0',
    validTime: '2026-02-28T00:00:00.000Z',
    knowableAt: '2026-03-10T08:00:00.000Z',
    recordedAt: '2026-03-10T09:00:00.000Z',
    subjectType: 'INSTITUTION',
    institutionRef: `perf.authority.${i}`,
    displayLabel: `perf.authority.${i}`,
    legalReviewState: 'RESEARCH_REQUIRED',
  };
}

/** Synthetic export as NDJSON lines, manifest first; yields lazily so no full export text is held. */
export function* syntheticIntegrityExportLines(n: number, asOf = '2026-06-30T12:00:00.000Z'): Generator<string> {
  const digests: string[] = new Array<string>(n);
  for (let i = 0; i < n; i += 1) digests[i] = exportRecordDigest('graph_node', perfExportNode(i), asOf);
  const sorted = [...digests].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  yield JSON.stringify({
    schema: 'sunrey.civic_integrity.export_manifest.v1',
    manifestDigest: exportManifestDigest(asOf, sorted),
    asOf,
    recordCount: n,
  });
  for (let i = 0; i < n; i += 1) {
    yield JSON.stringify({ schema: 'sunrey.civic_integrity.export_record.v1', digest: digests[i], kind: 'graph_node', payload: perfExportNode(i) });
  }
}

function exportRebuild(n: number): string {
  const result = rebuildAsOfFromLines(syntheticIntegrityExportLines(n));
  if (!result.ok || result.graphSnapshotDigest === undefined) {
    throw new Error(`rebuildAsOf failed: ${result.reason}`);
  }
  return result.graphSnapshotDigest;
}

function wiseSplitWorkload(n: number): string {
  const rng = new SeededRng(0x4411);
  const contributions = Array.from({ length: n }, (_, i) =>
    Object.freeze({ epochPseudonym: `psi.perf.${String(i).padStart(7, '0')}`, deltaRMinor: BigInt(1 + rng.int(0, 9_999)) }),
  );
  const shares = wiseSplit(contributions, 10_000_000_000_000n);
  let total = 0n;
  const hash = createHash('sha256');
  for (const row of shares) {
    total += row.quantity;
    hash.update(`${row.epochPseudonym}:${row.quantity}\n`);
  }
  if (total !== 10_000_000_000_000n) {
    throw new Error('WISE split does not conserve the emission');
  }
  return hash.digest('hex');
}

async function eventStreamReplay(clients: number): Promise<string> {
  const log = await buildSimulationCivicEventLog();
  const hash = createHash('sha256');
  for (let c = 0; c < clients; c += 1) {
    for (const event of log.replay()) {
      const { envelopeDigest, ...rest } = event;
      if (digestCipApiEnvelope(rest) !== envelopeDigest) {
        throw new Error('envelope digest mismatch during replay');
      }
      if (c === 0) hash.update(envelopeDigest);
    }
  }
  return hash.digest('hex');
}

function deterministicBytes(label: string, length: number): Buffer {
  const out = Buffer.alloc(length);
  let block = createHash('sha256').update(label).digest();
  for (let offset = 0; offset < length; offset += 32) {
    block.copy(out, offset, 0, Math.min(32, length - offset));
    block = createHash('sha256').update(block).digest();
  }
  return out;
}

function testimonySealSplit(count: number, plaintextBytes = 1_048_576): string {
  const hash = createHash('sha256');
  for (let t = 0; t < count; t += 1) {
    const plaintext = deterministicBytes(`perf-testimony-${t}`, plaintextBytes);
    const key = deterministicBytes(`perf-key-${t}`, 32);
    const iv = deterministicBytes(`perf-iv-${t}`, 12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    const rng = new SeededRng(0x5a5a + t);
    const split = shamirSplitGf256({
      secret: key,
      threshold: 3,
      shareCount: 5,
      randomCoefficient: (len) => Uint8Array.from(Array.from({ length: len }, () => rng.int(0, 255))),
    });
    if (!split.ok) throw new Error('testimony key split failed');
    hash.update(tag).update(createHash('sha256').update(ciphertext).digest());
    for (const share of split.value) hash.update(share.shareBytes);
  }
  return hash.digest('hex');
}

function testimonyKeyRecombination(n: number): string {
  const hash = createHash('sha256');
  const rng = new SeededRng(0x7e57);
  for (let t = 0; t < n; t += 1) {
    const key = deterministicBytes(`perf-quorum-key-${t}`, 32);
    const split = shamirSplitGf256({
      secret: key,
      threshold: 3,
      shareCount: 5,
      randomCoefficient: (len) => Uint8Array.from(Array.from({ length: len }, () => rng.int(0, 255))),
    });
    if (!split.ok) throw new Error('split failed');
    const combined = shamirCombineGf256(3, [split.value[0]!, split.value[2]!, split.value[4]!]);
    if (!combined.ok || Buffer.compare(Buffer.from(combined.value), key) !== 0) {
      throw new Error('3-of-5 recombination did not recover the key');
    }
    hash.update(combined.value);
  }
  return hash.digest('hex');
}

const WORKLOADS: Readonly<Record<string, (operations: number) => string | Promise<string>>> = Object.freeze({
  claim_engine_batch: claimEngineBatch,
  verification_assignment: verificationAssignment,
  export_rebuild_as_of: exportRebuild,
  wise_split: wiseSplitWorkload,
  event_stream_replay: eventStreamReplay,
  testimony_seal_split: testimonySealSplit,
  testimony_key_recombination: testimonyKeyRecombination,
});

export type SkyreyPerfWorkloadOptions = Readonly<{
  /** Scaled testimony plaintext size for PERF_SMOKE (default full 1 MiB). */
  readonly plaintextBytes?: number;
}>;

/** Runs one workload at an explicit size; used by the byte-identical optimisation checks. */
export async function runSkyreyPerfWorkload(
  targetId: string,
  operations: number,
  options: SkyreyPerfWorkloadOptions = {},
): Promise<string> {
  const run = WORKLOADS[targetId];
  if (!run) throw new Error(`unknown SkyRey performance workload ${targetId}`);
  if (targetId === 'testimony_seal_split') {
    return testimonySealSplit(operations, options.plaintextBytes ?? 1_048_576);
  }
  return run(operations);
}

export async function runSkyreyPerformanceSuite(
  profile: SkyreyPerfProfile,
  options: Readonly<{ readonly only?: readonly string[] }> = {},
): Promise<SkyreyPerformanceReportV1> {
  const { scale, budgetMargin } = SKYREY_PERF_PROFILES[profile];
  const results: SkyreyPerfTargetResult[] = [];
  const durationsMs: Record<string, number> = {};
  const withinBudget: Record<string, boolean> = {};
  let peakRss = process.memoryUsage().rss;
  for (const target of SKYREY_PERF_TARGETS) {
    if (options.only && !options.only.includes(target.targetId)) continue;
    if (target.status === 'NOT_MEASURED') {
      results.push(
        Object.freeze({
          targetId: target.targetId,
          status: 'NOT_MEASURED',
          operations: 0,
          budgetMs: null,
          outputDigest: null,
          notMeasuredReason: target.notMeasuredReason ?? 'not measured',
        }),
      );
      continue;
    }
    const operations = Math.max(1, Math.round(target.fullScaleOperations * scale));
    const budgetMs = Math.max(50, Math.round(target.fullScaleBudgetMs * scale * budgetMargin));
    const workloadOptions: SkyreyPerfWorkloadOptions | undefined =
      target.targetId === 'testimony_seal_split' && target.fullScaleOperations === 1
        ? { plaintextBytes: Math.max(4096, Math.round(1_048_576 * scale)) }
        : undefined;
    const started = nowMs();
    const outputDigest = await runSkyreyPerfWorkload(target.targetId, operations, workloadOptions);
    const elapsed = nowMs() - started;
    peakRss = Math.max(peakRss, process.memoryUsage().rss);
    durationsMs[target.targetId] = elapsed;
    withinBudget[target.targetId] = elapsed <= budgetMs;
    results.push(Object.freeze({ targetId: target.targetId, status: 'MEASURED', operations, budgetMs, outputDigest }));
  }
  const body = { schema: SKYREY_PERFORMANCE_REPORT_SCHEMA, profile, productionSlaClaimed: false as const, targets: results };
  return Object.freeze({
    ...body,
    targets: Object.freeze(results),
    reportDigest: sha256Hex(stableAssuranceJson(body)),
    runMetadata: Object.freeze({
      durationsMs: Object.freeze(durationsMs),
      withinBudget: Object.freeze(withinBudget),
      peakRssMiB: Math.round(peakRss / 1_048_576),
      node: process.version,
    }),
  });
}
