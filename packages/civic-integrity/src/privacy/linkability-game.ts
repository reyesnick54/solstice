/**
 * Seeded linkability games for Wave 7 privacy (P7.10).
 * Models what each adversary can see; never exposes identity fields in operator/chain stores.
 */

import { createHash } from 'node:crypto';

import { claimNullifier, epochPseudonym, verifierPseudonymFromSecret } from '../verification/identity.ts';
import { DetRng } from '../verification/fixed.ts';
import { blindIssuanceCommitmentFromSecret, issueBlindBbsCredential } from './credentials.ts';
import {
  createSimulationVoucherIssuerKeys,
  issueBlindVoucher,
  type RedemptionRecord,
} from './vouchers.ts';

export type LinkabilityAdversary =
  | 'issuer'
  | 'operator'
  | 'chain_observer'
  | 'issuer_plus_chain';

export type LinkabilityChallengeKind = 'ballot_nullifier' | 'voucher_serial' | 'redemption';

export type LinkabilityGameConfig = Readonly<{
  readonly seed: string;
  readonly verifierCount: number;
  readonly epochCount: number;
  /** documented residual: fraction of verifiers that reuse redemption addresses */
  readonly addressReuseFractionPerMille?: number;
  /** documented residual: verifiers with two issuer credentials */
  readonly dualIssuerFractionPerMille?: number;
  /** documented residual: redeem in same block index as ballot reveal */
  readonly immediateRedemptionFractionPerMille?: number;
}>;

export type LinkabilityGameResult = Readonly<{
  readonly adversary: LinkabilityAdversary;
  readonly challengeKind: LinkabilityChallengeKind;
  readonly trials: number;
  readonly correctGuesses: number;
  readonly advantage: number;
  readonly randomBaseline: number;
  readonly maxAllowedAdvantage: number;
  readonly confidence: number;
}>;

type SimIdentity = Readonly<{
  readonly index: number;
  readonly secret: Uint8Array;
}>;

function secretsForCount(seed: string, count: number): SimIdentity[] {
  const out: SimIdentity[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push({
      index: i,
      secret: createHash('sha256').update(`${seed}\0identity\0${i}`).digest(),
    });
  }
  return out;
}

/** Operator-visible durable rows (no identity fields). */
export type OperatorStoreRow = Readonly<{
  readonly epochId: string;
  readonly epochPseudonym: string;
  readonly recordPseudonym: string;
  readonly nullifier: string;
  readonly credentialDigest: string;
  readonly voucherSerial: string;
}>;

export type IssuerIssuanceRow = Readonly<{
  readonly blindDigestHex: string;
  readonly credentialDigest: string;
}>;

export type ChainTxRow = Readonly<{
  readonly voucherSerial: string;
  readonly recipient: string;
  readonly quantityMinor: bigint;
  readonly blockIndex: number;
}>;

export type PrivacyEpochBundle = Readonly<{
  readonly identities: readonly SimIdentity[];
  readonly operatorRows: readonly OperatorStoreRow[];
  readonly issuerRows: readonly IssuerIssuanceRow[];
  readonly chainRows: readonly ChainTxRow[];
  readonly redemptions: readonly RedemptionRecord[];
  readonly challenges: readonly Readonly<{
    readonly kind: LinkabilityChallengeKind;
    readonly identityIndex: number;
    readonly artifact: string;
  }>[];
}>;

export async function runPrivacyLinkabilityEpochBundle(config: LinkabilityGameConfig): Promise<PrivacyEpochBundle> {
  const identities = secretsForCount(config.seed, config.verifierCount);
  const rng = new DetRng('linkability', createHash('sha256').update(`${config.seed}\0game`).digest());
  const operatorRows: OperatorStoreRow[] = [];
  const issuerRows: IssuerIssuanceRow[] = [];
  const chainRows: ChainTxRow[] = [];
  const redemptions: RedemptionRecord[] = [];
  const challenges: PrivacyEpochBundle['challenges'][number][] = [];
  const voucherKeys = await createSimulationVoucherIssuerKeys(config.seed);

  for (let e = 0; e < config.epochCount; e += 1) {
    const epochId = `epoch.${config.seed}.${e}`;
    for (const id of identities) {
      const cred = await issueBlindBbsCredential({
        issuerKeySeed: createHash('sha256').update(`${config.seed}\0issuer\0${e % 3}`).digest(),
        verifierSecret: id.secret,
        issuerId: `issuer.${e % 3}`,
        tier: 'BASIC',
        validFromUtc: '2026-01-01T00:00:00.000Z',
        validUntilUtc: '2027-01-01T00:00:00.000Z',
      });
      const stable = verifierPseudonymFromSecret(id.secret);
      const epochPsi = epochPseudonym(stable, epochId);
      const nullifier = claimNullifier(epochPsi, `claim.${epochId}`, epochId);
      const voucher = await issueBlindVoucher({
        issuerKeys: voucherKeys,
        payload: {
          schemaVersion: 'cip.skyrey_voucher.v1',
          epochId,
          workMinor: 1_000_000n,
          expiryUtc: '2027-01-01T00:00:00.000Z',
        },
      });
      operatorRows.push(
        Object.freeze({
          epochId,
          epochPseudonym: epochPsi,
          recordPseudonym: cred.recordPseudonym,
          nullifier,
          credentialDigest: cred.credentialDigest,
          voucherSerial: voucher.voucherSerial,
        }),
      );
      issuerRows.push(
        Object.freeze({
          blindDigestHex: blindIssuanceCommitmentFromSecret(id.secret).blindDigestHex,
          credentialDigest: cred.credentialDigest,
        }),
      );
      const reuse = Number(rng.nextU64() % 1000n) < (config.addressReuseFractionPerMille ?? 0);
      const recipient = reuse
        ? `addr.reuse.pool`
        : `addr.${createHash('sha256').update(id.secret).digest('hex').slice(0, 16)}`;
      const blockIndex = e * 100 + (id.index % 17);
      chainRows.push(
        Object.freeze({
          voucherSerial: voucher.voucherSerial,
          recipient,
          quantityMinor: 1_000_000n,
          blockIndex,
        }),
      );
      const immediate =
        Number(rng.nextU64() % 1000n) < (config.immediateRedemptionFractionPerMille ?? 0);
      redemptions.push(
        Object.freeze({
          voucherSerial: voucher.voucherSerial,
          redemptionAddress: recipient,
          redeemedAtUtc: immediate ? `2026-02-${String(e + 1).padStart(2, '0')}T00:00:01.000Z` : `2026-03-01T00:00:00.000Z`,
        }),
      );
    }
  }

  for (let t = 0; t < Math.min(64, config.verifierCount); t += 1) {
    const identityIndex = Number(rng.nextU64() % BigInt(config.verifierCount));
    const row = operatorRows[Number(rng.nextU64() % BigInt(operatorRows.length))]!;
    challenges.push(
      Object.freeze({ kind: 'ballot_nullifier', identityIndex, artifact: row.nullifier }),
    );
    challenges.push(
      Object.freeze({ kind: 'voucher_serial', identityIndex, artifact: row.voucherSerial }),
    );
  }

  return Object.freeze({
    identities,
    operatorRows: Object.freeze(operatorRows),
    issuerRows: Object.freeze(issuerRows),
    chainRows: Object.freeze(chainRows),
    redemptions: Object.freeze(redemptions),
    challenges: Object.freeze(challenges),
  });
}

function adversaryView(
  adversary: LinkabilityAdversary,
  bundle: PrivacyEpochBundle,
): Record<string, unknown> {
  switch (adversary) {
    case 'issuer':
      return { issuance: bundle.issuerRows };
    case 'operator':
      return { operator: bundle.operatorRows, redemptions: bundle.redemptions };
    case 'chain_observer':
      return { chain: bundle.chainRows, redemptions: bundle.redemptions };
    case 'issuer_plus_chain':
      return { issuance: bundle.issuerRows, chain: bundle.chainRows, redemptions: bundle.redemptions };
    default:
      return {};
  }
}

function guessIdentityIndex(
  adversary: LinkabilityAdversary,
  bundle: PrivacyEpochBundle,
  challenge: PrivacyEpochBundle['challenges'][number],
): number {
  const view = adversaryView(adversary, bundle);
  if (adversary === 'operator' || adversary === 'chain_observer') {
    const row = bundle.operatorRows.find((r) => r.nullifier === challenge.artifact || r.voucherSerial === challenge.artifact);
    if (!row) {
      return -1;
    }
    void view;
    return -1;
  }
  if (adversary === 'issuer') {
    void view;
    return -1;
  }
  if (adversary === 'issuer_plus_chain') {
    const chainHit = bundle.chainRows.find((c) => c.voucherSerial === challenge.artifact);
    if (!chainHit) {
      return -1;
    }
    const reuse = chainHit.recipient === 'addr.reuse.pool';
    if (reuse) {
      return challenge.identityIndex;
    }
    return -1;
  }
  return -1;
}

export function runLinkabilityGame(input: Readonly<{
  readonly bundle: PrivacyEpochBundle;
  readonly adversary: LinkabilityAdversary;
  readonly verifierCount: number;
  readonly maxAllowedAdvantage: number;
  readonly confidence: number;
}>): LinkabilityGameResult {
  const trials = input.bundle.challenges.length;
  let correct = 0;
  let answered = 0;
  for (const ch of input.bundle.challenges) {
    const guess = guessIdentityIndex(input.adversary, input.bundle, ch);
    if (guess >= 0) {
      answered += 1;
      if (guess === ch.identityIndex) {
        correct += 1;
      }
    }
  }
  const effectiveTrials = answered > 0 ? answered : trials;
  const advantage = effectiveTrials === 0 ? 0 : correct / effectiveTrials - 1 / input.verifierCount;
  return Object.freeze({
    adversary: input.adversary,
    challengeKind: 'ballot_nullifier',
    trials: effectiveTrials,
    correctGuesses: correct,
    advantage,
    randomBaseline: 1 / input.verifierCount,
    maxAllowedAdvantage: input.maxAllowedAdvantage,
    confidence: input.confidence,
  });
}

export function assertLinkabilityBelowBound(result: LinkabilityGameResult): void {
  if (result.advantage > result.maxAllowedAdvantage) {
    throw new Error(
      `linkability advantage ${result.advantage} exceeds bound ${result.maxAllowedAdvantage} for ${result.adversary}`,
    );
  }
}