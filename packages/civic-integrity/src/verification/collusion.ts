import { civicRecordDigest } from '../codec/hash.ts';
import type { BridgingModel, BridgingRating } from './bridging.ts';
import { predictBridging } from './bridging.ts';
import { compareCodeUnits, ONE, q, qdiv, qmul, sideQ32 } from './fixed.ts';

export type CollusionParams = Readonly<{
  readonly minShared: number;
  readonly tau: bigint;
  readonly surpriseEps: bigint;
  readonly minCoSurprise: number;
  readonly tauSurprise: bigint;
  readonly gamma: bigint;
  readonly iota: bigint;
  readonly sMax: bigint;
}>;

export const DEFAULT_COLLUSION_PARAMS: CollusionParams = Object.freeze({
  minShared: 5,
  tau: q(1n, 10n),
  surpriseEps: q(3n, 100n),
  minCoSurprise: 2,
  tauSurprise: q(15n, 100n),
  gamma: q(15n, 100n),
  iota: q(10n, 100n),
  sMax: q(1n, 1n),
});

export type CollusionCluster = readonly string[];

export type CollusionDetectionResult = Readonly<{
  readonly clusters: readonly CollusionCluster[];
  readonly coordinationFlags: ReadonlyMap<string, boolean>;
  readonly cappedWeights: ReadonlyMap<string, bigint>;
  readonly recordDigest: string;
}>;

class UnionFind {
  private readonly parent = new Map<string, string>();

  constructor(ids: readonly string[]) {
    for (const id of ids) {
      this.parent.set(id, id);
    }
  }

  private find(x: string): string {
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let cur = x;
    while (this.parent.get(cur) !== root) {
      const next = this.parent.get(cur)!;
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) {
      return;
    }
  const root = compareCodeUnits(ra, rb) <= 0 ? ra : rb;
    const child = root === ra ? rb : ra;
    this.parent.set(child, root);
  }

  components(): Map<string, string[]> {
    const out = new Map<string, string[]>();
    for (const id of this.parent.keys()) {
      const root = this.find(id);
      const list = out.get(root) ?? [];
      list.push(id);
      out.set(root, list);
    }
    return out;
  }
}

function ratingsByVoter(ratings: readonly BridgingRating[]): Map<string, Map<string, bigint>> {
  const out = new Map<string, Map<string, bigint>>();
  for (const r of ratings) {
    let m = out.get(r.voter);
    if (!m) {
      m = new Map();
      out.set(r.voter, m);
    }
    m.set(r.claimId, r.r);
  }
  return out;
}

function capGroup(
  weights: Map<string, bigint>,
  members: readonly string[],
  capFraction: bigint,
): void {
  let total = 0n;
  for (const id of weights.keys()) {
    total += weights.get(id)!;
  }
  let sum = 0n;
  for (const m of members) {
    sum += weights.get(m) ?? 0n;
  }
  if (sum <= qmul(capFraction, total) || sum === 0n) {
    return;
  }
  const cap = qdiv(qmul(capFraction, total - sum), ONE - capFraction);
  for (const m of members) {
    const s = weights.get(m) ?? 0n;
    weights.set(m, (s * cap) / sum);
  }
}

function effectiveInfluence(raw: bigint, sMax: bigint): bigint {
  return raw < sMax ? raw : sMax;
}

export function coordinationFlagsForClusters(input: Readonly<{
  readonly clusters: readonly CollusionCluster[];
  readonly ratings: readonly BridgingRating[];
  readonly effectiveWeights: ReadonlyMap<string, bigint>;
  readonly gamma: bigint;
}>): ReadonlyMap<string, boolean> {
  const coordinationFlags = new Map<string, boolean>();
  for (const claimId of new Set(input.ratings.map((r) => r.claimId))) {
    let support = 0n;
    for (const r of input.ratings) {
      if (r.claimId !== claimId) {
        continue;
      }
      const w = input.effectiveWeights.get(r.voter) ?? 0n;
      if (r.r >= ONE / 2n) {
        support += w;
      }
    }
    let flagged = false;
    for (const cluster of input.clusters) {
      let clusterSupport = 0n;
      for (const r of input.ratings) {
        if (r.claimId !== claimId || !cluster.includes(r.voter)) {
          continue;
        }
        if (r.r >= ONE / 2n) {
          clusterSupport += input.effectiveWeights.get(r.voter) ?? 0n;
        }
      }
      if (clusterSupport > qmul(input.gamma, support) && support > 0n) {
        flagged = true;
        break;
      }
    }
    coordinationFlags.set(claimId, flagged);
  }
  return coordinationFlags;
}

export function detectCollusionAndCapInfluence(input: Readonly<{
  readonly model: BridgingModel;
  readonly ratings: readonly BridgingRating[];
  readonly stakeByVoter: ReadonlyMap<string, bigint>;
  readonly issuerByVoter: ReadonlyMap<string, string>;
  readonly params?: CollusionParams;
}>): CollusionDetectionResult {
  const params = input.params ?? DEFAULT_COLLUSION_PARAMS;
  const voters = [...input.stakeByVoter.keys()].sort(compareCodeUnits);
  const byVoter = ratingsByVoter(input.ratings);
  const uf = new UnionFind(voters);

  for (let i = 0; i < voters.length; i += 1) {
    for (let j = i + 1; j < voters.length; j += 1) {
      const vi = voters[i]!;
      const vj = voters[j]!;
      const mi = byVoter.get(vi);
      const mj = byVoter.get(vj);
      if (!mi || !mj) {
        continue;
      }
      const sharedClaims = [...mi.keys()].filter((c) => mj.has(c)).sort(compareCodeUnits);
      const n = sharedClaims.length;
      if (n < params.minShared) {
        continue;
      }
      let obs = 0;
      let exp = 0;
      let co = 0;
      for (const c of sharedClaims) {
        const ri = mi.get(c)!;
        const rj = mj.get(c)!;
        if (ri === rj) {
          obs += 1;
        }
        const predI = predictBridging(input.model, vi, c);
        const predJ = predictBridging(input.model, vj, c);
        if (sideQ32(predI) === sideQ32(predJ)) {
          exp += 1;
        }
        const resI = ri - predI;
        const resJ = rj - predJ;
        const bothHi = resI >= params.surpriseEps && resJ >= params.surpriseEps;
        const bothLo = resI <= -params.surpriseEps && resJ <= -params.surpriseEps;
        if (bothHi || bothLo) {
          co += 1;
        }
      }
      const excess = q(BigInt(obs - exp), BigInt(n));
      const surprise = q(BigInt(co), BigInt(n));
      if (excess >= params.tau || (co >= params.minCoSurprise && surprise >= params.tauSurprise)) {
        uf.union(vi, vj);
      }
    }
  }

  const clusters: CollusionCluster[] = [];
  for (const members of uf.components().values()) {
    if (members.length < 2) {
      continue;
    }
    clusters.push(Object.freeze([...members].sort(compareCodeUnits)));
  }
  clusters.sort((a, b) => compareCodeUnits(a[0]!, b[0]!));

  const rawEff = new Map<string, bigint>();
  for (const v of voters) {
    rawEff.set(v, effectiveInfluence(input.stakeByVoter.get(v) ?? 0n, params.sMax));
  }

  const coordinationFlags = coordinationFlagsForClusters({
    clusters,
    ratings: input.ratings,
    effectiveWeights: rawEff,
    gamma: params.gamma,
  });

  const capped = new Map(rawEff);
  for (const cluster of clusters) {
    capGroup(capped, cluster, params.gamma);
  }
  const issuers = [...new Set([...input.issuerByVoter.values()])].sort(compareCodeUnits);
  for (const issuer of issuers) {
    const members = voters.filter((v) => input.issuerByVoter.get(v) === issuer);
    capGroup(capped, members, params.iota);
  }

  const recordDigest = civicRecordDigest('sunrey/civic/collusion_epoch/v1', {
    clusters,
    coordinationFlags: [...coordinationFlags.entries()].sort((a, b) => compareCodeUnits(a[0], b[0])),
    cappedWeights: [...capped.entries()].sort((a, b) => compareCodeUnits(a[0], b[0])),
  });

  return Object.freeze({
    clusters,
    coordinationFlags,
    cappedWeights: capped,
    recordDigest,
  });
}