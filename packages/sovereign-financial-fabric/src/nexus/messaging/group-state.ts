import type { DeviceId, SolsticeIdentityId } from '@solstice/identity';
import { SecretValue } from '@solstice/security';

import { deriveEpochSecret, signPayload, stableWireBytes, verifyPayload } from './crypto.ts';
import type { NexusKeyPackage } from './key-package.ts';
import type { CommitId, EpochId, NexusMessagingResult, ProposalId, ProposalType } from './types.ts';

export type NexusMemberBinding = {
  readonly identityId: SolsticeIdentityId;
  readonly deviceId: DeviceId;
  readonly initKeyPem: string;
  readonly removed: boolean;
};

export type NexusProposal = {
  readonly proposalId: ProposalId;
  readonly type: ProposalType;
  readonly authorIdentityId: SolsticeIdentityId;
  readonly targetIdentityId?: SolsticeIdentityId;
  readonly targetDeviceId?: DeviceId;
  readonly keyPackage?: NexusKeyPackage;
  readonly createdAt: string;
};

export type NexusCommit = {
  readonly commitId: CommitId;
  readonly parentEpoch: number;
  readonly newEpoch: number;
  readonly epochId: EpochId;
  readonly appliedProposals: readonly ProposalId[];
  readonly authorIdentityId: SolsticeIdentityId;
  readonly signature: string;
  readonly createdAt: string;
};

export type NexusGroupState = {
  readonly conversationId: string;
  readonly epoch: number;
  readonly epochId: EpochId;
  readonly epochSecret: SecretValue;
  readonly rootSecret: SecretValue;
  readonly members: readonly NexusMemberBinding[];
  readonly pendingProposals: readonly NexusProposal[];
  readonly lastCommitId: CommitId | null;
};

export function createInitialGroupState(input: {
  conversationId: string;
  rootSecret: SecretValue;
  founder: NexusKeyPackage;
  invitees: readonly NexusKeyPackage[];
}): NexusGroupState {
  const members: NexusMemberBinding[] = [
    {
      identityId: input.founder.identityId,
      deviceId: input.founder.deviceId,
      initKeyPem: input.founder.initKeyPem,
      removed: false,
    },
    ...input.invitees.map((kp) => ({
      identityId: kp.identityId,
      deviceId: kp.deviceId,
      initKeyPem: kp.initKeyPem,
      removed: false,
    })),
  ];
  const epoch = 1;
  const epochSecret = deriveEpochSecret(input.rootSecret, epoch, input.conversationId);
  return {
    conversationId: input.conversationId,
    epoch,
    epochId: asEpochId(`${input.conversationId}:epoch:${epoch}`),
    epochSecret,
    rootSecret: input.rootSecret,
    members,
    pendingProposals: [],
    lastCommitId: null,
  };
}

export function asEpochId(value: string): EpochId {
  return value as EpochId;
}

export function asProposalId(value: string): ProposalId {
  return value as ProposalId;
}

export function asCommitId(value: string): CommitId {
  return value as CommitId;
}

export function propose(input: {
  state: NexusGroupState;
  proposal: NexusProposal;
  authorIsMember: boolean;
}): NexusMessagingResult<NexusGroupState> {
  if (!input.authorIsMember) {
    return { outcome: 'REFUSE', code: 'UNAUTHORIZED_PARTICIPANT', reason: 'proposer not in group' };
  }
  return {
    outcome: 'OK',
    value: { ...input.state, pendingProposals: [...input.state.pendingProposals, input.proposal] },
  };
}

export function commitWire(input: Omit<NexusCommit, 'signature'>): Uint8Array {
  return stableWireBytes([
    input.commitId,
    String(input.parentEpoch),
    String(input.newEpoch),
    input.epochId,
    input.appliedProposals.join(','),
    input.authorIdentityId,
    input.createdAt,
  ]);
}

export function signCommit(
  draft: Omit<NexusCommit, 'signature'>,
  privateKeyPem: string,
): NexusCommit {
  const privateKey = new SecretValue(privateKeyPem);
  const signature = signPayload(privateKey, commitWire(draft));
  return { ...draft, signature };
}

export function verifyCommitSignature(commit: NexusCommit, authorPublicKeyPem: string): boolean {
  const { signature, ...draft } = commit;
  return verifyPayload(authorPublicKeyPem, commitWire(draft), signature);
}

export function applyCommit(input: {
  state: NexusGroupState;
  commit: NexusCommit;
  authorPublicKeyPem: string;
  knownProposals: readonly NexusProposal[];
}): NexusMessagingResult<NexusGroupState> {
  const { commit } = input;
  if (commit.parentEpoch !== input.state.epoch) {
    return { outcome: 'REFUSE', code: 'STALE_EPOCH', reason: 'commit parent epoch stale' };
  }
  if (commit.newEpoch !== input.state.epoch + 1) {
    return { outcome: 'REFUSE', code: 'CONFLICTING_COMMIT', reason: 'non-sequential epoch' };
  }
  if (!verifyCommitSignature(commit, input.authorPublicKeyPem)) {
    return { outcome: 'REFUSE', code: 'INVALID_SIGNATURE', reason: 'commit signature invalid' };
  }
  let members = [...input.state.members];
  for (const proposalId of input.commit.appliedProposals) {
    const proposal = input.knownProposals.find((p) => p.proposalId === proposalId);
    if (!proposal) {
      continue;
    }
    members = applyProposalMembers(members, proposal);
  }
  const epochSecret = deriveEpochSecret(input.state.rootSecret, input.commit.newEpoch, input.state.conversationId);
  return {
    outcome: 'OK',
    value: {
      ...input.state,
      epoch: input.commit.newEpoch,
      epochId: input.commit.epochId,
      epochSecret,
      members,
      pendingProposals: input.state.pendingProposals.filter(
        (p) => !input.commit.appliedProposals.includes(p.proposalId),
      ),
      lastCommitId: input.commit.commitId,
    },
  };
}

function applyProposalMembers(
  members: NexusMemberBinding[],
  proposal: NexusProposal,
): NexusMemberBinding[] {
  switch (proposal.type) {
    case 'INVITE_PARTICIPANT':
    case 'ADD_DEVICE':
      if (!proposal.keyPackage) {
        return members;
      }
      if (
        members.some(
          (m) => m.identityId === proposal.keyPackage!.identityId && m.deviceId === proposal.keyPackage!.deviceId,
        )
      ) {
        return members;
      }
      return [
        ...members,
        {
          identityId: proposal.keyPackage.identityId,
          deviceId: proposal.keyPackage.deviceId,
          initKeyPem: proposal.keyPackage.initKeyPem,
          removed: false,
        },
      ];
    case 'REMOVE_PARTICIPANT':
      return members.map((m) =>
        m.identityId === proposal.targetIdentityId ? { ...m, removed: true } : m,
      );
    case 'REMOVE_DEVICE':
      return members.map((m) =>
        m.deviceId === proposal.targetDeviceId ? { ...m, removed: true } : m,
      );
    case 'REVOKE_CREDENTIAL':
      return members.map((m) =>
        m.deviceId === proposal.targetDeviceId ? { ...m, removed: true } : m,
      );
    default:
      return members;
  }
}

export function memberActiveAtEpoch(member: NexusMemberBinding, epoch: number, removedBefore?: number): boolean {
  if (member.removed && removedBefore !== undefined && epoch >= removedBefore) {
    return false;
  }
  return !member.removed;
}