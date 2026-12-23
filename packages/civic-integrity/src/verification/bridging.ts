import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import { compareCodeUnits, DetRng, ONE, q, qdiv, qmul } from './fixed.ts';

export type BridgingRating = Readonly<{
  readonly voter: string;
  readonly claimId: string;
  readonly r: bigint;
}>;

export type BridgingParams = Readonly<{
  readonly epochs: number;
  readonly lr: bigint;
  readonly regIntercept: bigint;
  readonly regFactor: bigint;
  readonly initScale: bigint;
  readonly maxRatings: number;
}>;

export const DEFAULT_BRIDGING_PARAMS: BridgingParams = Object.freeze({
  epochs: 120,
  lr: q(5n, 100n),
  regIntercept: q(15n, 100n),
  regFactor: q(3n, 100n),
  initScale: q(1n, 10n),
  maxRatings: 200_000,
});

/**
 * v2 fit: intercept regularization is lighter so `mu + b_c` can sit near the claim's
 * absolute support. v1 keeps `DEFAULT_BRIDGING_PARAMS` for bit-for-bit replay.
 */
export const DEFAULT_BRIDGING_PARAMS_V2: BridgingParams = Object.freeze({
  ...DEFAULT_BRIDGING_PARAMS,
  epochs: 160,
  regIntercept: q(3n, 100n),
});

export type BridgingModel = Readonly<{
  readonly mu: bigint;
  readonly bV: ReadonlyMap<string, bigint>;
  readonly bC: ReadonlyMap<string, bigint>;
  readonly fV: ReadonlyMap<string, bigint>;
  readonly fC: ReadonlyMap<string, bigint>;
  readonly digest: string;
}>;

function sortedRatings(ratings: readonly BridgingRating[]): BridgingRating[] {
  return [...ratings].sort(
    (a, b) => compareCodeUnits(a.claimId, b.claimId) || compareCodeUnits(a.voter, b.voter),
  );
}

function encodeModelPayload(mu: bigint, maps: readonly [ReadonlyMap<string, bigint>, ...ReadonlyMap<string, bigint>[]]): Buffer {
  const chunks: Buffer[] = [encodeString(mu.toString(10))];
  for (const map of maps) {
    const keys = [...map.keys()].sort(compareCodeUnits);
    for (const key of keys) {
      chunks.push(encodeString(key), encodeString(map.get(key)!.toString(10)));
    }
  }
  return Buffer.concat(chunks);
}

export function bridgingModelDigest(model: Pick<BridgingModel, 'mu' | 'bV' | 'bC' | 'fV' | 'fC'>): string {
  const payload = encodeModelPayload(model.mu, [model.bV, model.bC, model.fV, model.fC]);
  return civicDomainDigest('sunrey/civic/bridge_model/v1', payload);
}

export function foldedBridgingModelDigest(
  coreDigest: string,
  folded: Readonly<{ readonly bV: ReadonlyMap<string, bigint>; readonly fV: ReadonlyMap<string, bigint> }>,
): string {
  const payload = Buffer.concat([
    encodeString(coreDigest),
    encodeModelPayload(0n, [folded.bV, new Map(), folded.fV, new Map()]),
  ]);
  return civicDomainDigest('sunrey/civic/bridge_model_folded/v1', payload);
}

export function predictBridging(
  model: Pick<BridgingModel, 'mu' | 'bV' | 'bC' | 'fV' | 'fC'>,
  voter: string,
  claimId: string,
): bigint {
  const bV = model.bV.get(voter) ?? 0n;
  const bC = model.bC.get(claimId) ?? 0n;
  const fV = model.fV.get(voter) ?? 0n;
  const fC = model.fC.get(claimId) ?? 0n;
  return model.mu + bV + bC + qmul(fV, fC);
}

export function fitBridging(
  ratingsInput: readonly BridgingRating[],
  beaconSeed: Uint8Array,
  params: BridgingParams = DEFAULT_BRIDGING_PARAMS,
  weights?: ReadonlyMap<string, bigint>,
): BridgingModel {
  if (ratingsInput.length > params.maxRatings) {
    throw new Error('bridging fit exceeds rating cap (fail closed)');
  }
  const ratings = sortedRatings(ratingsInput);
  const rng = new DetRng('sunrey/civic/bridge-init/v1', beaconSeed);

  // Weights shape influence, not learning speed: normalise so the most trusted voter has weight ONE.
  // A voter with no weight entry has weight 0 (unknown accounts never bend the model).
  let wmax = 0n;
  if (weights) {
    for (const w of weights.values()) {
      if (w > wmax) {
        wmax = w;
      }
    }
  }
  const wOf = (voter: string): bigint => {
    if (!weights) {
      return ONE;
    }
    if (wmax <= 0n) {
      return 0n;
    }
    return qdiv(weights.get(voter) ?? 0n, wmax);
  };

  // Voters and claims get parameters in code-unit order so the RNG draw order is fixed. A voter
  // whose normalised weight is 0 (or who has no weight entry) gets no parameters and its ratings are
  // ignored entirely, so it cannot shift the RNG stream, mu or any claim parameter.
  const voters = [...new Set(ratings.map((x) => x.voter))]
    .filter((voter) => wOf(voter) > 0n)
    .sort(compareCodeUnits);
  const activeVoters = new Set(voters);
  const claims = [...new Set(ratings.filter((x) => activeVoters.has(x.voter)).map((x) => x.claimId))].sort(
    compareCodeUnits,
  );

  const bV = new Map<string, bigint>();
  const fV = new Map<string, bigint>();
  const bC = new Map<string, bigint>();
  const fC = new Map<string, bigint>();

  for (const voter of voters) {
    bV.set(voter, 0n);
    fV.set(voter, rng.smallQ(params.initScale));
  }
  for (const claimId of claims) {
    bC.set(claimId, 0n);
    fC.set(claimId, rng.smallQ(params.initScale));
  }

  let mu = 0n;
  for (let pass = 0; pass < params.epochs; pass += 1) {
    for (const x of ratings) {
      if (!activeVoters.has(x.voter)) {
        continue;
      }
      const wV = wOf(x.voter);
      const b_v = bV.get(x.voter)!;
      const b_c = bC.get(x.claimId)!;
      const f_v = fV.get(x.voter)!;
      const f_c = fC.get(x.claimId)!;
      const pred = mu + b_v + b_c + qmul(f_v, f_c);
      const err = qmul(wV, x.r - pred);
      mu += qmul(params.lr, err);
      bV.set(x.voter, b_v + qmul(params.lr, err - qmul(params.regIntercept, b_v)));
      bC.set(x.claimId, b_c + qmul(params.lr, err - qmul(params.regIntercept, b_c)));
      const f_v_new = f_v + qmul(params.lr, qmul(err, f_c) - qmul(params.regFactor, f_v));
      const f_c_new = f_c + qmul(params.lr, qmul(err, f_v) - qmul(params.regFactor, f_c));
      fV.set(x.voter, f_v_new);
      fC.set(x.claimId, f_c_new);
    }
  }

  const frozen = {
    mu,
    bV: Object.freeze(bV) as ReadonlyMap<string, bigint>,
    bC: Object.freeze(bC) as ReadonlyMap<string, bigint>,
    fV: Object.freeze(fV) as ReadonlyMap<string, bigint>,
    fC: Object.freeze(fC) as ReadonlyMap<string, bigint>,
  };
  const digest = bridgingModelDigest(frozen);
  return Object.freeze({ ...frozen, digest });
}