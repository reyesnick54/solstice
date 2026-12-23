import type { PobvParameterSet } from './params.ts';
import { ONE, qmul } from './fixed.ts';
import { compareCodeUnit } from './fixed.ts';
import type { CommittedBallot, RevealedBallot } from './types.ts';

function unionFindParent(parent: Map<string, string>, id: string): string {
  let root = id;
  while (parent.get(root) !== root) {
    root = parent.get(root)!;
  }
  let cursor = id;
  while (cursor !== root) {
    const next = parent.get(cursor)!;
    parent.set(cursor, root);
    cursor = next;
  }
  return root;
}

function union(parent: Map<string, string>, left: string, right: string): void {
  const rootL = unionFindParent(parent, left);
  const rootR = unionFindParent(parent, right);
  if (rootL === rootR) {
    return;
  }
  if (compareCodeUnit(rootL, rootR) < 0) {
    parent.set(rootR, rootL);
  } else {
    parent.set(rootL, rootR);
  }
}

export type CollusionCapResult = {
  readonly cappedInfluenceByPseudonym: ReadonlyMap<string, bigint>;
  readonly brigadePairsJoined: number;
};

/** Correlated-surprise caps plus optional co-timing pairs (off by default). */
export function applyCollusionCaps(input: {
  readonly ballots: readonly RevealedBallot[];
  readonly baseInfluenceQ32: ReadonlyMap<string, bigint>;
  readonly params: PobvParameterSet;
  readonly committedBallots?: readonly CommittedBallot[];
  readonly issuerIdByPseudonym?: ReadonlyMap<string, string>;
}): CollusionCapResult {
  const pseudonyms = [...input.baseInfluenceQ32.keys()].sort(compareCodeUnit);
  const parent = new Map<string, string>();
  for (const pseudo of pseudonyms) {
    parent.set(pseudo, pseudo);
  }

  const claims = [...new Set(input.ballots.map((b) => b.claimId))].sort(compareCodeUnit);
  const byClaim = new Map<string, RevealedBallot[]>();
  for (const ballot of input.ballots) {
    const list = byClaim.get(ballot.claimId) ?? [];
    list.push(ballot);
    byClaim.set(ballot.claimId, list);
  }

  let brigadePairsJoined = 0;
  for (let i = 0; i < pseudonyms.length; i += 1) {
    for (let j = i + 1; j < pseudonyms.length; j += 1) {
      const a = pseudonyms[i]!;
      const b = pseudonyms[j]!;
      let sameDirection = 0n;
      let overlap = 0n;
      for (const claimId of claims) {
        const votes = byClaim.get(claimId) ?? [];
        const voteA = votes.find((v) => v.pseudonym === a);
        const voteB = votes.find((v) => v.pseudonym === b);
        if (!voteA || !voteB) {
          continue;
        }
        overlap += 1n;
        const dirA = voteA.ratingQ32 >= input.params.theta ? 1n : 0n;
        const dirB = voteB.ratingQ32 >= input.params.theta ? 1n : 0n;
        if (dirA === dirB) {
          sameDirection += 1n;
        }
      }
      if (overlap === 0n) {
        continue;
      }
      const issuerA = input.issuerIdByPseudonym?.get(a);
      const issuerB = input.issuerIdByPseudonym?.get(b);
      if (issuerA && issuerB && issuerA !== issuerB) {
        continue;
      }
      const expected = qmul(overlap, qmul(input.params.iota, ONE));
      const surprise = sameDirection * ONE - expected;
      if (surprise > input.params.iota * overlap) {
        union(parent, a, b);
        brigadePairsJoined += 1;
      }
    }
  }

  if (input.params.coTiming.enabled && input.committedBallots) {
    joinCoTimingPairs({
      parent,
      committed: input.committedBallots,
      params: input.params,
      onJoin: () => {
        brigadePairsJoined += 1;
      },
    });
  }

  const componentSize = new Map<string, number>();
  for (const pseudo of pseudonyms) {
    const root = unionFindParent(parent, pseudo);
    componentSize.set(root, (componentSize.get(root) ?? 0) + 1);
  }

  const capped = new Map<string, bigint>();
  for (const pseudo of pseudonyms) {
    const base = input.baseInfluenceQ32.get(pseudo) ?? 0n;
    const root = unionFindParent(parent, pseudo);
    const size = componentSize.get(root) ?? 1;
    if (size <= 1) {
      capped.set(pseudo, base);
      continue;
    }
    const penalty = qmul(input.params.gamma, BigInt(size - 1));
    const factor = ONE - penalty > 0n ? ONE - penalty : 0n;
    capped.set(pseudo, qmul(base, factor));
  }

  return Object.freeze({ cappedInfluenceByPseudonym: capped, brigadePairsJoined });
}

function joinCoTimingPairs(input: {
  readonly parent: Map<string, string>;
  readonly committed: readonly CommittedBallot[];
  readonly params: PobvParameterSet;
  readonly onJoin: () => void;
}): void {
  const windowMs = BigInt(input.params.coTiming.commitWindowMs);
  const minClaims = input.params.coTiming.minCoTimingClaims;
  const byPair = new Map<string, Set<string>>();

  const sorted = [...input.committed].sort((a, b) =>
    compareCodeUnit(a.pseudonym, b.pseudonym) || compareCodeUnit(a.claimId, b.claimId),
  );

  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const left = sorted[i]!;
      const right = sorted[j]!;
      if (left.pseudonym === right.pseudonym) {
        break;
      }
      const delta =
        left.commitInstantMs > right.commitInstantMs
          ? left.commitInstantMs - right.commitInstantMs
          : right.commitInstantMs - left.commitInstantMs;
      if (delta > windowMs) {
        break;
      }
      const pairKey =
        compareCodeUnit(left.pseudonym, right.pseudonym) < 0
          ? `${left.pseudonym}|${right.pseudonym}`
          : `${right.pseudonym}|${left.pseudonym}`;
      const claims = byPair.get(pairKey) ?? new Set<string>();
      claims.add(left.claimId);
      claims.add(right.claimId);
      byPair.set(pairKey, claims);
    }
  }

  for (const [pairKey, claims] of byPair) {
    if (claims.size < minClaims) {
      continue;
    }
    const [left, right] = pairKey.split('|');
    if (!left || !right) {
      continue;
    }
    union(input.parent, left, right);
    input.onJoin();
  }
}