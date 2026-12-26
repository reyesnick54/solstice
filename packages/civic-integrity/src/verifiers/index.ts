/**
 * P9.8 independent proof verifiers. They depend only on the civic codec, the Merkle hashing rules,
 * the WISE emission rules and public data (API responses, the integrity export, anchored digests) —
 * never on SunRey's database. Each returns { ok, reason } so a CLI or browser can show why a check failed.
 */

import { encodeString } from '@solstice/sunrey-chain/blocks';
import { wiseEmissionTotal, wiseSplit, workMinorToWQ32 } from '@solstice/sunrey-chain/native-assets/wise';
import { wiseParameterSetForEpoch } from '@solstice/sunrey-chain/native-assets/skyrey-emission-schedule';

import { civicDomainDigest } from '../codec/hash.ts';
import { digestCipApiEnvelope, type CipApiEnvelope } from '../api/envelope.ts';
import { buildCegGraphSnapshot } from '../graph/query.ts';
import type { CegEdge } from '../graph/edges.ts';
import type { CegNode } from '../graph/nodes.ts';
import { exportManifestDigest, exportRecordDigest } from '../integrity-read/export.ts';
import { buildVerificationEpochRoot, type VerificationEpochRootInputs } from '../verification/epoch-root.ts';

export type VerificationOutcome = Readonly<{ readonly ok: boolean; readonly reason: string }>;

const pass = (reason: string): VerificationOutcome => Object.freeze({ ok: true, reason });
const fail = (reason: string): VerificationOutcome => Object.freeze({ ok: false, reason });

// ── Inclusion ─────────────────────────────────────────────────────────────────────────────────────

export type CivicInclusionProof = Readonly<{
  readonly leafDigest: string;
  readonly leafIndex: number;
  /** Number of leaves in the batch (from the evidence-batch response). */
  readonly leafCount: number;
  readonly siblings: readonly string[];
}>;

function internalHash(left: string, right: string): string {
  return civicDomainDigest('sunrey/civic/evidence_batch_internal/v1', Buffer.concat([encodeString(left), encodeString(right)]));
}

/**
 * Checks a Merkle inclusion proof from the proof alone (sorted leaves, odd node carried up), and that
 * the root is one of the roots seen in EvidenceAnchor transactions when `anchoredRoots` is given.
 */
export function verifyInclusion(
  proof: CivicInclusionProof,
  root: string,
  anchoredRoots?: ReadonlySet<string>,
): VerificationOutcome {
  if (!Number.isInteger(proof.leafIndex) || !Number.isInteger(proof.leafCount) || proof.leafIndex < 0 || proof.leafIndex >= proof.leafCount) {
    return fail('leaf index out of range');
  }
  let hash = proof.leafDigest;
  let index = proof.leafIndex;
  let width = proof.leafCount;
  let cursor = 0;
  while (width > 1) {
    const isCarry = index === width - 1 && width % 2 === 1;
    if (!isCarry) {
      const sibling = proof.siblings[cursor];
      if (sibling === undefined || !/^[0-9a-f]{64}$/.test(sibling)) {
        return fail('missing or malformed sibling');
      }
      hash = index % 2 === 0 ? internalHash(hash, sibling) : internalHash(sibling, hash);
      cursor += 1;
    }
    index = Math.floor(index / 2);
    width = Math.ceil(width / 2);
  }
  if (cursor !== proof.siblings.length) {
    return fail('unused siblings in proof');
  }
  const computed = civicDomainDigest('sunrey/civic/evidence_batch_root/v1', encodeString(hash));
  if (computed !== root) {
    return fail('computed root does not match');
  }
  if (anchoredRoots && !anchoredRoots.has(root)) {
    return fail('root is not in any EvidenceAnchor transaction');
  }
  return pass('leaf is included in the anchored batch');
}

// ── Envelope ──────────────────────────────────────────────────────────────────────────────────────

/** Recomputes envelopeDigest for a cip.api_envelope.v1 body (e.g. a relayed API response). */
export function verifyEnvelope(envelope: unknown): VerificationOutcome {
  if (!envelope || typeof envelope !== 'object') {
    return fail('not an object');
  }
  const body = envelope as CipApiEnvelope & { readonly padding?: string };
  if (body.schema !== 'cip.api_envelope.v1') {
    return fail('not a cip.api_envelope.v1 envelope');
  }
  const { envelopeDigest, padding: _padding, ...rest } = body;
  let computed: string;
  try {
    computed = digestCipApiEnvelope(rest as never);
  } catch (error) {
    return fail(`envelope does not encode: ${error instanceof Error ? error.message : String(error)}`);
  }
  return computed === envelopeDigest ? pass('envelopeDigest matches') : fail('envelopeDigest does not match');
}

// ── As-of rebuild from the integrity export ───────────────────────────────────────────────────────

export type AsOfRebuildResult = VerificationOutcome &
  Readonly<{ readonly recordCount?: number; readonly graphSnapshotDigest?: string; readonly manifestDigest?: string }>;

/**
 * Rebuilds the graph snapshot as of the export's date from P9.3 export NDJSON (all pages concatenated):
 * every record digest and the manifest digest must recompute, and, when given, the rebuilt
 * cegGraphSnapshotDigest must equal `expectedGraphSnapshotDigest`.
 */
export function rebuildAsOf(exportNdjson: string, expectedGraphSnapshotDigest?: string): AsOfRebuildResult {
  return rebuildAsOfFromLines(exportNdjson.split('\n'), expectedGraphSnapshotDigest);
}

/**
 * Streaming form of `rebuildAsOf` (Wave 11 / P11.4): reads export lines one at a time, so a caller
 * that yields lines lazily never holds the whole export text. Each record digest is checked as the
 * record arrives; failures are reported in the same order as before (completeness, then digests,
 * then the manifest digest), so results are identical to `rebuildAsOf` on the same lines.
 */
export function rebuildAsOfFromLines(lines: Iterable<string>, expectedGraphSnapshotDigest?: string): AsOfRebuildResult {
  let manifest: { manifestDigest?: string; asOf?: string; recordCount?: number } | undefined;
  const pending: { digest: string; kind: string; payload: unknown }[] = [];
  const digests: string[] = [];
  const nodes: CegNode[] = [];
  const edges: CegEdge[] = [];
  let recordCount = 0;
  let firstDigestFailure: string | null = null;

  const accept = (record: { digest: string; kind: string; payload: unknown }, asOf: string) => {
    recordCount += 1;
    if (firstDigestFailure === null && exportRecordDigest(record.kind, record.payload, asOf) !== record.digest) {
      firstDigestFailure = `record ${record.digest.slice(0, 12)} does not match its digest`;
    }
    digests.push(record.digest);
    if (record.kind === 'graph_node') nodes.push(record.payload as CegNode);
    else if (record.kind === 'graph_edge') edges.push(record.payload as CegEdge);
  };

  for (const line of lines) {
    if (line.trim().length === 0) continue;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return fail('malformed NDJSON line');
    }
    if (parsed.schema === 'sunrey.civic_integrity.export_manifest.v1') {
      if (manifest && manifest.manifestDigest !== parsed.manifestDigest) {
        return fail('pages come from different exports');
      }
      const first = manifest === undefined;
      manifest = parsed as typeof manifest;
      if (first && typeof manifest?.asOf === 'string') {
        for (const record of pending.splice(0)) accept(record, manifest.asOf);
      }
      continue;
    }
    const record = { digest: String(parsed.digest), kind: String(parsed.kind), payload: parsed.payload };
    if (manifest?.asOf) accept(record, manifest.asOf);
    else pending.push(record);
  }
  if (!manifest?.asOf || !manifest.manifestDigest) {
    return fail('export manifest missing');
  }
  if (recordCount !== manifest.recordCount) {
    return fail(`export incomplete: ${recordCount} of ${manifest.recordCount} records`);
  }
  if (firstDigestFailure !== null) {
    return fail(firstDigestFailure);
  }
  digests.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (exportManifestDigest(manifest.asOf, digests) !== manifest.manifestDigest) {
    return fail('manifest digest does not match the records');
  }
  const snapshot = buildCegGraphSnapshot({ mode: 'asKnown', at: manifest.asOf as never, nodes, edges });
  if (expectedGraphSnapshotDigest !== undefined && snapshot.digest !== expectedGraphSnapshotDigest) {
    return Object.freeze({ ...fail('rebuilt graph snapshot digest differs'), graphSnapshotDigest: snapshot.digest });
  }
  return Object.freeze({
    ...pass('export verified and graph rebuilt as of its date'),
    recordCount,
    graphSnapshotDigest: snapshot.digest,
    manifestDigest: manifest.manifestDigest,
  });
}

// ── Gate replay (public level) ────────────────────────────────────────────────────────────────────

/**
 * Public-level gate replay: recomputes the verification epoch root from the published component
 * digests (revealed-ballot root, capped weights, models, gate decisions) and compares it with the
 * anchored root. Ballot-level replay needs the private reveals and is not public (Wave 7).
 */
export function replayGate(epochExport: VerificationEpochRootInputs, anchoredEpochRoot: string): VerificationOutcome {
  let computed: string;
  try {
    computed = buildVerificationEpochRoot(epochExport);
  } catch (error) {
    return fail(`epoch export does not encode: ${error instanceof Error ? error.message : String(error)}`);
  }
  return computed === anchoredEpochRoot ? pass('epoch root replays to the anchored root') : fail('epoch root differs from the anchored root');
}

// ── Measure replay ────────────────────────────────────────────────────────────────────────────────

export { replayMeasure } from '../measures/replay.ts';

// ── Emission ──────────────────────────────────────────────────────────────────────────────────────

export type PublishedEmission = Readonly<{
  readonly epoch: bigint;
  readonly parameterSetVersion: string;
  readonly contributions: readonly Readonly<{ readonly epochPseudonym: string; readonly deltaRMinor: bigint }>[];
  /** EMIT_EPOCH totalQuantity. */
  readonly totalQuantity: bigint;
  /** Optional published per-pseudonym split (quantity by pseudonym). */
  readonly split?: readonly Readonly<{ readonly epochPseudonym: string; readonly quantity: bigint }>[];
}>;

/** Recomputes E_e = min(Cap_e, φ·W_e) and the WISE split from settled work and checks EMIT_EPOCH. */
export function verifyEmission(published: PublishedEmission): VerificationOutcome {
  let wQ32 = 0n;
  for (const row of published.contributions) {
    wQ32 += workMinorToWQ32(row.deltaRMinor);
  }
  const params = wiseParameterSetForEpoch(published.parameterSetVersion, published.epoch);
  const total = wiseEmissionTotal(wQ32, params);
  if (total !== published.totalQuantity) {
    return fail(`emission total ${published.totalQuantity} differs from recomputed ${total}`);
  }
  if (published.split) {
    const recomputed = wiseSplit(published.contributions, total);
    const byPsi = new Map(recomputed.map((s) => [s.epochPseudonym, s.quantity]));
    if (published.split.length !== recomputed.length) {
      return fail('split row count differs');
    }
    for (const row of published.split) {
      if (byPsi.get(row.epochPseudonym) !== row.quantity) {
        return fail(`split for ${row.epochPseudonym} differs`);
      }
    }
  }
  return pass('emission total and split recompute from settled work');
}
