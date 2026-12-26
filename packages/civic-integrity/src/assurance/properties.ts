import { asUtcInstant } from '@solstice/domain';

import { civicDomainDigest } from '../codec/hash.ts';
import { issueGateDecision } from '../gate/decision.ts';
import { civicEvidenceBatchRoot } from '../evidence/merkle.ts';
import {
  ALLOWED_TRANSITIONS,
  applyTransition,
  isAllowedTransition,
  transitionRequiresGateDecision,
} from '../status/transitions.ts';
import {
  claimId,
  CLAIM_STATUSES,
  createProposedClaim,
  type Claim,
  type ClaimStatus,
} from '../status/status.ts';
import { CivicSeededRng, type CivicSeededRng as CivicSeededRngType } from './rng.ts';

const SAMPLE_INSTANT = asUtcInstant('2026-01-01T00:00:00.000Z');

export function fuzzCivicCodecDeterminism(rng: CivicSeededRngType, cases: number): void {
  for (let i = 0; i < cases; i += 1) {
    const payload = rng.bytes(rng.int(0, 48));
    const a = civicDomainDigest('sunrey/civic/claim/v1', payload);
    const b = civicDomainDigest('sunrey/civic/claim/v1', payload);
    if (a !== b) {
      throw new Error('civicDomainDigest not deterministic');
    }
    const wrongDomain = civicDomainDigest('sunrey/civic/ballot_commitment/v1', payload);
    if (a === wrongDomain && payload.length > 0) {
      throw new Error('domain separation failed');
    }
  }
}

export function fuzzClaimTransitionTable(rng: CivicSeededRngType, cases: number): void {
  const id = claimId('fuzz-claim');
  for (let i = 0; i < cases; i += 1) {
    const from = rng.pick(CLAIM_STATUSES);
    const to = rng.pick(CLAIM_STATUSES);
    const allowed = isAllowedTransition(from, to);
    const tableAllows = ALLOWED_TRANSITIONS[from].includes(to);
    if (allowed !== tableAllows) {
      throw new Error(`isAllowedTransition drift ${from}->${to}`);
    }
    let claim = createProposedClaim({ claimId: id, recordedAt: SAMPLE_INSTANT });
    for (const step of ['UNDER_VERIFICATION'] as const) {
      if (claim.status === step) {
        break;
      }
      if (isAllowedTransition(claim.status, step)) {
        const stepped = applyTransition(claim, step, SAMPLE_INSTANT);
        if (!stepped.ok) {
          break;
        }
        claim = stepped.value;
      }
    }
    if (!allowed || from !== claim.status) {
      continue;
    }
  }
}

export function fuzzGateOnlyAfterIntake(rng: CivicSeededRngType, cases: number): void {
  for (let i = 0; i < cases; i += 1) {
    const id = claimId(`gate-fuzz-${rng.int(0, 9999)}`);
    let claim = createProposedClaim({ claimId: id, recordedAt: SAMPLE_INSTANT });
    const intake = applyTransition(
      claim as Claim & { readonly status: 'PROPOSED' },
      'UNDER_VERIFICATION',
      SAMPLE_INSTANT,
    );
    if (!intake.ok) {
      throw new Error('intake failed');
    }
    claim = intake.value;
    const gateTargets = ALLOWED_TRANSITIONS.UNDER_VERIFICATION.filter(
      (status) => status === 'CORROBORATED' || status === 'DISPUTED' || status === 'OPEN' || status === 'NEEDS_EVIDENCE',
    );
    const to = rng.pick(gateTargets);
    const withoutGate = applyTransition(claim as Claim & { readonly status: 'UNDER_VERIFICATION' }, to);
    if (withoutGate.ok) {
      throw new Error('gate-required transition succeeded without GateDecision');
    }
    const conditions =
      to === 'NEEDS_EVIDENCE'
        ? { C1: false, C2: true, C3: true, C4: true, C5: true, C6: true }
        : to === 'OPEN'
          ? { C1: true, C2: true, C3: false, C4: true, C5: true, C6: true }
          : { C1: true, C2: true, C3: true, C4: true, C5: true, C6: true };
    const gate = issueGateDecision({
      claimId: id,
      from: 'UNDER_VERIFICATION',
      to,
      conditions,
      bridgingModelDigest: '0'.repeat(64),
      epochReference: 'epoch-0',
      parameterSetVersion: 'v0',
    });
    const withGate = applyTransition(
      claim as Claim & { readonly status: 'UNDER_VERIFICATION' },
      to,
      gate,
      SAMPLE_INSTANT,
    );
    if (!withGate.ok) {
      continue;
    }
    if (withGate.value.statusHistory.length !== claim.statusHistory.length + 1) {
      throw new Error('status history not append-only');
    }
  }
}

export function fuzzMerkleSortedLeaves(rng: CivicSeededRngType, cases: number): void {
  for (let i = 0; i < cases; i += 1) {
    const count = rng.int(1, 8);
    const digests: string[] = [];
    for (let j = 0; j < count; j += 1) {
      digests.push(civicDomainDigest('sunrey/civic/evidence_batch_leaf/v1', rng.bytes(16)));
    }
    const sorted = [...digests].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const rootA = civicEvidenceBatchRoot(sorted);
    const rootB = civicEvidenceBatchRoot([...sorted].reverse());
    if (rootA !== rootB) {
      throw new Error('civicEvidenceBatchRoot must be permutation-invariant');
    }
    if (count > 1) {
      const shuffled = [...digests];
      const swap = rng.int(0, count - 1);
      if (swap > 0) {
        [shuffled[0], shuffled[swap]] = [shuffled[swap]!, shuffled[0]!];
      }
      const rootC = civicEvidenceBatchRoot(shuffled);
      if (rootC !== rootA) {
        throw new Error('civicEvidenceBatchRoot must sort leaves canonically');
      }
    }
  }
}

export function runSkyReyFuzzSmoke(seed: number, propertyCases: number): { readonly seed: number; readonly cases: number } {
  const rng = new CivicSeededRng(seed);
  fuzzCivicCodecDeterminism(rng, propertyCases);
  fuzzClaimTransitionTable(rng, propertyCases);
  fuzzGateOnlyAfterIntake(rng, Math.min(propertyCases, 32));
  fuzzMerkleSortedLeaves(rng, propertyCases);
  return { seed, cases: propertyCases };
}

export function terminalStatuses(): readonly ClaimStatus[] {
  return CLAIM_STATUSES.filter((status) => ALLOWED_TRANSITIONS[status].length === 0);
}

export function gateRequiredStatuses(): readonly ClaimStatus[] {
  return CLAIM_STATUSES.filter((status) => transitionRequiresGateDecision(status));
}