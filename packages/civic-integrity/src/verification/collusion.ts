import { civicRecordDigest } from '../codec/hash.ts';
import type { BridgingModel, BridgingRating } from './bridging.ts';
import { predictBridging } from './bridging.ts';
import { shouldUnionPairV2, sortVoters, type ChanceCollusionParams } from './collusion-chance.ts';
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
  /** v2 chance-corrected edges; omit for legacy excess-agreement path. */
  readonly chanceCorrected?: ChanceCollusionParams;
}>;

export const DEFAULT_COLLUSION_PARAMS: CollusionParams = Object.freeze({
  minShared: 5,
  tau: q(1n, 10n),
  surpriseEps: q(3n, 10n),
  minCoSurprise: 2,
  tauSurprise: q(15n, 100n),
  gamma: q(15n, 100n),
  iota: q(10n, 100n),
  sMax: q(1n, 1n),
});

/** P7.1 adversarial release: fewer honest pairs join on two shared surprises alone. */
export const WAVE7_RELEASE_COLLUSION_PARAMS: CollusionParams = Object.freeze({
  ...DEFAULT_COLLUSION_PARAMS,
  minShared: 10,
  minCoSurprise: 5,
  tauSurprise: q(25n, 100n),
});

export type CollusionCluster = readonly string[];

export type CollusionDetectionResult = Readonly<{
  readonly clusters: readonly CollusionCluster[];
  readonly coordinationFlags: ReadonlyMap<string, boolean>;
  readonly cappedWeights: ReadonlyMap<string, bigint>;
  /** False when there are too few issuers for the iota cap to hold for all of them at once. */
  readonly issuerCapApplied: boolean;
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

/** A group within total / 2^CAP_TOLERANCE_SHIFT (plus one unit per member) of its cap counts as capped. */
export const CAP_TOLERANCE_SHIFT = 24n;
/** A joint cap result whose total fell below input total / 2^COLLAPSE_SHIFT is the infeasible all-zero solution. */
export const COLLAPSE_SHIFT = 20n;

/** Scale a group down so it holds at most `capFraction` of the total after scaling. Returns true if it scaled. */
function capGroup(
  weights: Map<string, bigint>,
  members: readonly string[],
  capFraction: bigint,
): boolean {
  let total = 0n;
  for (const id of weights.keys()) {
    total += weights.get(id)!;
  }
  let sum = 0n;
  for (const m of members) {
    sum += weights.get(m) ?? 0n;
  }
  // Integer rounding in qmul/qdiv/scaling can leave a group a few units over its cap forever, and the
  // joint caps converge geometrically, so a group within CAP_TOLERANCE of its cap counts as capped.
  const tolerance = (total >> CAP_TOLERANCE_SHIFT) + BigInt(members.length);
  if (sum === 0n || sum <= qmul(capFraction, total) + tolerance) {
    return false;
  }
  const cap = qdiv(qmul(capFraction, total - sum), ONE - capFraction);
  for (const m of members) {
    const s = weights.get(m) ?? 0n;
    weights.set(m, (s * cap) / sum);
  }
  return true;
}

/** Maximum capping rounds before failing closed (weights only ever decrease, so this converges). */
export const COLLUSION_CAP_MAX_ROUNDS = 512;

/**
 * Apply the cluster cap (gamma) and the issuer cap (iota) together until no group exceeds its share
 * of the final total. A single pass is not enough: capping one group lowers the total and can push
 * an already-capped group back over its share.
 *
 * The two caps can be jointly infeasible: when a cluster contains every verifier of several issuers,
 * the verifiers outside the cluster may not be able to hold (1 − gamma) of the total without some
 * issuer exceeding iota, and the only joint solution is every weight at zero. The issuer cap is also
 * infeasible outright with fewer than ceil(1 / iota) issuers. In both cases the cluster cap, which is
 * the anti-brigade control, stays binding and the issuer cap is not applied (issuerCapApplied = false,
 * which is part of the collusion record digest). If the clusters themselves cover every verifier with
 * positive weight and their caps sum below one, there is no independent support at all and every
 * weight is zero, so nothing can pass C4.
 */
export function applyInfluenceCaps(input: Readonly<{
  readonly weights: ReadonlyMap<string, bigint>;
  readonly clusters: readonly CollusionCluster[];
  readonly issuerByVoter: ReadonlyMap<string, string>;
  readonly gamma: bigint;
  readonly iota: bigint;
}>): Readonly<{ readonly capped: Map<string, bigint>; readonly issuerCapApplied: boolean; readonly rounds: number }> {
  const voters = [...input.weights.keys()].sort(compareCodeUnits);
  const issuers = [...new Set(voters.map((v) => input.issuerByVoter.get(v) ?? 'unknown'))].sort(compareCodeUnits);
  const issuerGroups = issuers.map((issuer) => voters.filter((v) => (input.issuerByVoter.get(v) ?? 'unknown') === issuer));
  const minIssuers = input.iota > 0n ? (ONE + input.iota - 1n) / input.iota : 0n;
  const issuerCapFeasible = input.iota > 0n && BigInt(issuers.length) >= minIssuers;

  const clustered = new Set(input.clusters.flat());
  const independent = voters.some((v) => !clustered.has(v) && (input.weights.get(v) ?? 0n) > 0n);
  if (!independent && input.clusters.length > 0 && BigInt(input.clusters.length) * input.gamma < ONE) {
    return Object.freeze({ capped: new Map(voters.map((v) => [v, 0n] as const)), issuerCapApplied: false, rounds: 0 });
  }

  const run = (withIssuerCap: boolean): Readonly<{ capped: Map<string, bigint>; rounds: number }> | null => {
    const capped = new Map(input.weights);
    for (let rounds = 0; rounds < COLLUSION_CAP_MAX_ROUNDS; rounds += 1) {
      let scaled = false;
      for (const cluster of input.clusters) {
        scaled = capGroup(capped, cluster, input.gamma) || scaled;
      }
      if (withIssuerCap) {
        for (const group of issuerGroups) {
          scaled = capGroup(capped, group, input.iota) || scaled;
        }
      }
      if (!scaled) {
        return { capped, rounds };
      }
    }
    return null;
  };

  const totalOf = (m: ReadonlyMap<string, bigint>) => [...m.values()].reduce((a, b) => a + b, 0n);
  const initialTotal = totalOf(input.weights);
  if (issuerCapFeasible) {
    const joint = run(true);
    // An infeasible joint system has only the all-zero solution: the iteration decays toward zero and
    // "converges" once weights are dust. Treat a collapse below 2^-COLLAPSE_SHIFT of the input total as infeasible.
    if (joint && totalOf(joint.capped) > initialTotal >> COLLAPSE_SHIFT) {
      return Object.freeze({ capped: joint.capped, issuerCapApplied: true, rounds: joint.rounds });
    }
  }
  const clusterOnly = run(false);
  if (!clusterOnly) {
    throw new Error('cluster caps did not converge (fail closed)');
  }
  return Object.freeze({ capped: clusterOnly.capped, issuerCapApplied: false, rounds: clusterOnly.rounds });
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

function unionPairsV1(
  voters: readonly string[],
  byVoter: ReadonlyMap<string, Map<string, bigint>>,
  model: BridgingModel,
  params: CollusionParams,
  uf: UnionFind,
): void {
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
        const predI = predictBridging(model, vi, c);
        const predJ = predictBridging(model, vj, c);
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
}

function unionPairsV2(
  voters: readonly string[],
  byVoter: ReadonlyMap<string, Map<string, bigint>>,
  model: BridgingModel,
  params: CollusionParams,
  ratings: readonly BridgingRating[],
  uf: UnionFind,
): void {
  const cc = params.chanceCorrected!;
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
      if (
        shouldUnionPairV2({
          vi,
          vj,
          sharedClaims,
          model,
          byVoter,
          ratings,
          params: cc,
        })
      ) {
        uf.union(vi, vj);
      }
    }
  }
}

export function detectCollusionAndCapInfluence(input: Readonly<{
  readonly model: BridgingModel;
  readonly ratings: readonly BridgingRating[];
  readonly stakeByVoter: ReadonlyMap<string, bigint>;
  readonly issuerByVoter: ReadonlyMap<string, string>;
  readonly params?: CollusionParams;
}>): CollusionDetectionResult {
  const params = input.params ?? DEFAULT_COLLUSION_PARAMS;
  const voters = sortVoters([...input.stakeByVoter.keys()]);
  const byVoter = ratingsByVoter(input.ratings);
  const uf = new UnionFind(voters);

  if (params.chanceCorrected) {
    unionPairsV2(voters, byVoter, input.model, params, input.ratings, uf);
  } else {
    unionPairsV1(voters, byVoter, input.model, params, uf);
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

  const { capped, issuerCapApplied } = applyInfluenceCaps({
    weights: rawEff,
    clusters,
    issuerByVoter: input.issuerByVoter,
    gamma: params.gamma,
    iota: params.iota,
  });

  const recordDigest = civicRecordDigest('sunrey/civic/collusion_epoch/v1', {
    clusters,
    issuerCapApplied,
    coordinationFlags: [...coordinationFlags.entries()].sort((a, b) => compareCodeUnits(a[0], b[0])),
    cappedWeights: [...capped.entries()].sort((a, b) => compareCodeUnits(a[0], b[0])),
  });

  return Object.freeze({
    clusters,
    coordinationFlags,
    cappedWeights: capped,
    issuerCapApplied,
    recordDigest,
  });
}