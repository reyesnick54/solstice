import { exploreModel, requireVerified, type FormalModel, type Transition } from '../explore.ts';
import type { ModelCheckResult } from '../types.ts';

/** Abstract stores — must never gain a joint key (I3). */
export type BallotPrivacyState = {
  readonly ballotSlot: string;
  readonly rewardSlot: string;
  readonly linkageTableSize: number;
  readonly step: number;
};

const BOUNDS = { maxStates: 256, maxDepth: 5 } as const;

export const ballotPrivacyModel: FormalModel<BallotPrivacyState> = {
  modelId: 'CIP_BALLOT_IDENTITY_SEPARATION',
  modelVersion: '1.0.0',
  bounds: BOUNDS,
  init: () => ({
    ballotSlot: 'ballot:pseudonym-1',
    rewardSlot: 'reward:voucher-1',
    linkageTableSize: 0,
    step: 0,
  }),
  key: (s) => `${s.ballotSlot}:${s.rewardSlot}:${s.linkageTableSize}:${s.step}`,
  invariants: {
    NO_IDENTITY_BALLOT_LINK_TABLE: (s) => s.linkageTableSize === 0,
    PSEUDONYM_ONLY_HANDLES: (s) => s.ballotSlot.startsWith('ballot:') && s.rewardSlot.startsWith('reward:'),
  },
  actionProperties: {
    STORE_BALLOT_NEVER_LINKS: (_before, action, after) => {
      if (!action.startsWith('record_')) {
        return true;
      }
      return after.linkageTableSize === 0;
    },
  },
  next: (state) => {
    if (state.step >= BOUNDS.maxDepth) {
      return [];
    }
    const n = state.step + 1;
    const out: Transition<BallotPrivacyState>[] = [];
    out.push({
      name: 'record_ballot',
      next: {
        ballotSlot: `ballot:pseudonym-${n}`,
        rewardSlot: state.rewardSlot,
        linkageTableSize: 0,
        step: n,
      },
    });
    out.push({
      name: 'record_reward',
      next: {
        ballotSlot: state.ballotSlot,
        rewardSlot: `reward:voucher-${n}`,
        linkageTableSize: 0,
        step: n,
      },
    });
    return out;
  },
};

export function modelCheckBallotPrivacy(): ModelCheckResult {
  const result = exploreModel(ballotPrivacyModel);
  requireVerified(result);
  return result;
}