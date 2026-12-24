/** Shared verifier vectors (api/sunrey-civic-verifier-vectors-v1.json), generated from the TypeScript implementation. */

import { asUtcInstant } from '@solstice/domain';

import { buildCipApiEnvelope, type CipApiEnvelope } from '../api/envelope.ts';
import { civicEvidenceBatchInclusionProof, civicEvidenceBatchRoot } from '../evidence/merkle.ts';

function leaf(seed: number): string {
  return (seed * 2654435761).toString(16).padStart(64, '0').slice(-64);
}

function plain(envelope: CipApiEnvelope): unknown {
  return JSON.parse(JSON.stringify(envelope, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)));
}

export function buildSdkVectors(): unknown {
  const inclusion = [];
  for (const n of [1, 2, 3, 5, 8, 11]) {
    const leaves = Array.from({ length: n }, (_, i) => leaf(i + 1)).sort();
    const root = civicEvidenceBatchRoot(leaves);
    for (const index of new Set([0, Math.floor(n / 2), n - 1])) {
      const proof = civicEvidenceBatchInclusionProof(leaves, leaves[index]!)!;
      inclusion.push({ ...proof, leafCount: n, root, valid: true });
    }
    if (n > 1) {
      const proof = civicEvidenceBatchInclusionProof(leaves, leaves[0]!)!;
      inclusion.push({ ...proof, leafCount: n, root: leaf(999).replace(/^./, 'f'), valid: false });
    }
  }

  const asOf = asUtcInstant('2026-06-30T12:00:00.000Z');
  const good = [
    buildCipApiEnvelope({
      data: { claimId: 'cip.claim.fixture.1', amountMinor: 1234n, nested: { b: 2, a: [1, 'x', null, true] } },
      dataState: 'SIMULATION_FIXTURE',
      networkState: 'simulation',
      asOf,
      mode: 'asKnown',
      provenance: { anchorRefs: [], parameterSetVersions: ['p2', 'p1'] },
      labels: ['NOT_A_RANKING', 'NON_PRODUCTION_TEST_COINS'],
    }),
    buildCipApiEnvelope({
      data: { Zeta: 'ünïcödé — "quoted"\n\ttab', é: 2, '😀': 3, ratio: 0.000015, big: 1e21, small: -2.25, empty: {} },
      dataState: 'TESTNET',
      networkState: 'testnet',
      asOf,
      mode: 'asPublished',
      provenance: {
        graphSnapshotDigest: 'ab'.repeat(32),
        anchorRefs: [
          { txId: 'tx-b', batchRoot: 'cd'.repeat(32) },
          { txId: 'tx-a' },
        ],
        parameterSetVersions: ['cip.params.v1'],
      },
      labels: ['NOT_A_RANKING'],
      page: { nextCursor: 'cursor-2' },
    }),
  ].map(plain);
  const envelopes = [
    ...good.map((envelope) => ({ envelope, valid: true })),
    { envelope: { ...(good[0] as object), data: { claimId: 'cip.claim.fixture.2' } }, valid: false },
    { envelope: { ...(good[1] as object), labels: ['NOT_A_RANKING', 'INSUFFICIENT_EVIDENCE'] }, valid: false },
  ];
  return { schema: 'sunrey.civic_verifier_vectors.v1', schemaVersion: 'v1', inclusion, envelopes };
}
