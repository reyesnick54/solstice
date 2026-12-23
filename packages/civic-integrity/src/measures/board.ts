/**
 * Methodology board — quorum-signed, append-only governance for measure policy (P8.1).
 * Signing via SUITE_SUNREY_ED25519_V1 (packages/security), genesis pattern from verification/identity.ts.
 */

import type { UtcInstant } from '@solstice/domain';
import {
  createDefaultCryptoSuiteRegistry,
  createSecurityProviderCatalog,
  SUITE_SUNREY_ED25519_V1,
} from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import { compareCodeUnits } from './common.ts';
import { labelContainsPoliticalTerm } from './political-label-terms.ts';

export const CIP_BOARD_DECISION_SCHEMA = 'cip.board_decision.v1' as const;

export type BoardDecisionKind =
  | 'ADD_MEMBER'
  | 'REMOVE_MEMBER'
  | 'APPROVE_DOMAIN_TAXONOMY'
  | 'ASSIGN_COMMITMENT_DOMAIN'
  | 'APPROVE_EVIDENCE_WEIGHTS'
  | 'SET_PUBLICATION_THRESHOLDS'
  | 'APPROVE_LENS_VERSION'
  | 'RETIRE_LENS_VERSION'
  | 'SET_DEFAULT_LENS'
  | 'RECORD_ERRATUM';

export type BoardMember = Readonly<{
  readonly memberKeyId: string;
  readonly publicKeyHex: string;
  readonly suiteId: string;
  readonly displayName: string;
  readonly employingOrganisation: string;
  readonly isSunReyStaff: boolean;
  readonly activeFrom: UtcInstant;
  readonly activeUntil: UtcInstant | null;
}>;

export type DomainTaxonomyEntry = Readonly<{
  readonly domainId: string;
  readonly label: string;
  readonly description: string;
}>;

export type ApproveDomainTaxonomyPayload = Readonly<{
  readonly schemaVersion: 'cip.measure.domain_taxonomy.v1';
  readonly entries: readonly DomainTaxonomyEntry[];
}>;

export type AssignCommitmentDomainPayload = Readonly<{
  readonly assignments: Readonly<Record<string, string>>;
}>;

export type ApproveEvidenceWeightsPayload = Readonly<{
  readonly weights: Readonly<{
    readonly CORROBORATED: string;
    readonly SOURCE_ATTESTED: string;
    readonly SCHEMA_VALID: string;
    readonly HELD: string;
  }>;
}>;

export type SetPublicationThresholdsPayload = Readonly<{
  readonly wMinQ32: string;
  readonly kappaMinQ32: string;
}>;

export type ApproveLensVersionPayload = Readonly<{
  readonly lensSpecDigest: string;
  readonly methodDigest: string;
  readonly lensId: string;
  readonly version: string;
}>;

export type RetireLensVersionPayload = Readonly<{
  readonly lensId: string;
  readonly version: string;
}>;

export type SetDefaultLensPayload = Readonly<{
  readonly lensId: string;
  readonly version: string;
  readonly domainId: string;
}>;

export type AddMemberPayload = Readonly<{
  readonly member: BoardMember;
}>;

export type RemoveMemberPayload = Readonly<{
  readonly memberKeyId: string;
}>;

export type BoardDecisionPayload =
  | AddMemberPayload
  | RemoveMemberPayload
  | ApproveDomainTaxonomyPayload
  | AssignCommitmentDomainPayload
  | ApproveEvidenceWeightsPayload
  | SetPublicationThresholdsPayload
  | ApproveLensVersionPayload
  | RetireLensVersionPayload
  | SetDefaultLensPayload
  | Readonly<{ readonly erratumTextDigest: string; readonly supersedesDecisionId: string }>;

export type BoardApproval = Readonly<{
  readonly memberKeyId: string;
  readonly signatureHex: string;
}>;

export type BoardDissent = Readonly<{
  readonly memberKeyId: string;
  readonly dissentTextDigest: string;
  readonly signatureHex: string;
}>;

export type BoardDecisionV1 = Readonly<{
  readonly schemaVersion: typeof CIP_BOARD_DECISION_SCHEMA;
  readonly decisionId: string;
  readonly kind: BoardDecisionKind;
  readonly payload: BoardDecisionPayload;
  readonly payloadDigest: string;
  readonly effectiveFrom: UtcInstant;
  readonly supersedes?: string;
  readonly decidedAt: UtcInstant;
  readonly approvals: readonly BoardApproval[];
  readonly recusals: readonly string[];
  readonly dissents: readonly BoardDissent[];
  readonly decisionDigest: string;
}>;

export type BoardQuorumPolicy = Readonly<{
  readonly k: number;
  readonly minNonSunReyInQuorum: number;
}>;

export const TESTNET_BOARD_QUORUM: BoardQuorumPolicy = Object.freeze({ k: 3, minNonSunReyInQuorum: 1 });

function signatureProvider() {
  const suite = createDefaultCryptoSuiteRegistry().get(SUITE_SUNREY_ED25519_V1);
  if (!suite.ok || !suite.value.signatureAlgorithm) {
    throw new TypeError(`CryptoSuite ${SUITE_SUNREY_ED25519_V1} unavailable`);
  }
  const provider = createSecurityProviderCatalog().signature(suite.value.signatureAlgorithm);
  if (!provider.ok) {
    throw new TypeError(provider.error.message);
  }
  return { suiteId: suite.value.suiteId as string, provider: provider.value };
}

export function boardPayloadDigest(kind: BoardDecisionKind, payload: BoardDecisionPayload): string {
  return civicRecordDigest('sunrey/civic/board_decision/v1', { kind, payload });
}

export function boardDecisionDigest(body: Omit<BoardDecisionV1, 'decisionDigest'>): string {
  return civicRecordDigest('sunrey/civic/board_decision/v1', { ...body, digestTag: 'decision' });
}

export function validateDomainTaxonomy(payload: ApproveDomainTaxonomyPayload): void {
  for (const entry of payload.entries) {
    const hit = labelContainsPoliticalTerm(entry.label);
    if (hit) {
      throw new Error(`taxonomy label refused: political term ${hit}`);
    }
    if (labelContainsPoliticalTerm(entry.description)) {
      throw new Error('taxonomy description refused: political term');
    }
  }
}

export class MethodologyBoardRegistry {
  private readonly members = new Map<string, BoardMember>();
  private readonly decisions: BoardDecisionV1[] = [];
  private readonly genesisApprovers: readonly string[];

  constructor(genesisApprovers: readonly string[]) {
    const approvers = [...new Set(genesisApprovers)].sort(compareCodeUnits);
    if (approvers.length < 2) {
      throw new Error('genesis requires two distinct operators');
    }
    this.genesisApprovers = Object.freeze(approvers);
  }

  genesisMembers(members: readonly BoardMember[]): void {
    if (this.members.size > 0) {
      throw new Error('genesis members already set');
    }
    for (const member of members) {
      this.members.set(member.memberKeyId, Object.freeze({ ...member }));
    }
  }

  activeMembersAt(asOf: UtcInstant): readonly BoardMember[] {
    const at = requireCanonicalCegUtcInstant(asOf);
    return Object.freeze(
      [...this.members.values()].filter((member) => {
        if (compareCodeUnits(at, member.activeFrom) < 0) {
          return false;
        }
        if (member.activeUntil && compareCodeUnits(at, member.activeUntil) > 0) {
          return false;
        }
        return true;
      }),
    );
  }

  appendDecision(input: {
    readonly decision: Omit<BoardDecisionV1, 'decisionDigest' | 'schemaVersion'>;
    readonly memberSeeds: Readonly<Record<string, string>>;
    readonly quorum: BoardQuorumPolicy;
  }): BoardDecisionV1 {
    const decidedAt = requireCanonicalCegUtcInstant(input.decision.decidedAt);
    const effectiveFrom = requireCanonicalCegUtcInstant(input.decision.effectiveFrom);
    const active = this.activeMembersAt(decidedAt);
    const activeIds = new Set(active.map((m) => m.memberKeyId));
    const recused = new Set(input.decision.recusals);

    const eligible = active.filter((m) => !recused.has(m.memberKeyId));
    if (input.decision.approvals.length < input.quorum.k) {
      throw new Error('quorum not met: insufficient approvals');
    }
    const nonSunRey = eligible.filter((m) => !m.isSunReyStaff && input.decision.approvals.some((a) => a.memberKeyId === m.memberKeyId));
    if (nonSunRey.length < input.quorum.minNonSunReyInQuorum) {
      throw new Error('quorum not met: requires non-SunRey member');
    }

    const approvals: BoardApproval[] = [];
    for (const approval of input.decision.approvals) {
      if (!activeIds.has(approval.memberKeyId) || recused.has(approval.memberKeyId)) {
        throw new Error(`approval from inactive or recused member ${approval.memberKeyId}`);
      }
      const member = this.members.get(approval.memberKeyId);
      if (!member) {
        throw new Error(`unknown member ${approval.memberKeyId}`);
      }
      if (member.suiteId !== SUITE_SUNREY_ED25519_V1) {
        throw new Error('member suite mismatch');
      }
      approvals.push(approval);
    }

    if (input.decision.kind === 'APPROVE_DOMAIN_TAXONOMY') {
      validateDomainTaxonomy(input.decision.payload as ApproveDomainTaxonomyPayload);
    }
    if (input.decision.kind === 'ADD_MEMBER') {
      const payload = input.decision.payload as AddMemberPayload;
      this.members.set(payload.member.memberKeyId, Object.freeze({ ...payload.member }));
    }
    if (input.decision.kind === 'REMOVE_MEMBER') {
      const payload = input.decision.payload as RemoveMemberPayload;
      const existing = this.members.get(payload.memberKeyId);
      if (!existing) {
        throw new Error('remove unknown member');
      }
      this.members.set(
        payload.memberKeyId,
        Object.freeze({ ...existing, activeUntil: decidedAt }),
      );
    }

    const sealed = Object.freeze({
      schemaVersion: CIP_BOARD_DECISION_SCHEMA,
      ...input.decision,
      decidedAt,
      effectiveFrom,
      approvals: Object.freeze([...approvals]),
      decisionDigest: boardDecisionDigest({
        schemaVersion: CIP_BOARD_DECISION_SCHEMA,
        ...input.decision,
        decidedAt,
        effectiveFrom,
        approvals: Object.freeze([...approvals]),
      } as Omit<BoardDecisionV1, 'decisionDigest'>),
    }) as BoardDecisionV1;
    this.decisions.push(sealed);
    return sealed;
  }

  boardDecisions(): readonly BoardDecisionV1[] {
    return Object.freeze([...this.decisions]);
  }

  activeDecisions(kind: BoardDecisionKind, asOf: UtcInstant): readonly BoardDecisionV1[] {
    const at = requireCanonicalCegUtcInstant(asOf);
  const sorted = [...this.decisions]
      .filter((d) => d.kind === kind && compareCodeUnits(d.effectiveFrom, at) <= 0)
      .sort((a, b) => compareCodeUnits(a.effectiveFrom, b.effectiveFrom));
    const latestByChain = new Map<string, BoardDecisionV1>();
    for (const decision of sorted) {
      const key = decision.supersedes ?? decision.decisionId;
      latestByChain.set(key, decision);
      latestByChain.set(decision.decisionId, decision);
    }
    const inForce: BoardDecisionV1[] = [];
    const seen = new Set<string>();
    for (const decision of sorted) {
      if (seen.has(decision.decisionId)) {
        continue;
      }
      const newer = sorted.filter(
        (other) => other.supersedes === decision.decisionId && compareCodeUnits(other.effectiveFrom, at) <= 0,
      );
      if (newer.length === 0) {
        inForce.push(decision);
        seen.add(decision.decisionId);
      }
    }
    return Object.freeze(inForce);
  }
}

export function signBoardApproval(input: {
  readonly body: Omit<BoardDecisionV1, 'decisionDigest' | 'schemaVersion' | 'approvals'>;
  readonly memberKeyId: string;
  readonly publicKeyHex: string;
  readonly seedHex: string;
}): BoardApproval {
  const digest = boardDecisionDigest({
    schemaVersion: CIP_BOARD_DECISION_SCHEMA,
    ...input.body,
    approvals: [],
    dissents: input.body.dissents ?? [],
  } as Omit<BoardDecisionV1, 'decisionDigest'>);
  const { provider } = signatureProvider();
  const signed = provider.signRaw(input.seedHex, input.publicKeyHex, Buffer.from(digest, 'hex'));
  if (!signed.ok) {
    throw new TypeError(signed.error.message);
  }
  return Object.freeze({
    memberKeyId: input.memberKeyId,
    signatureHex: signed.value.toString('hex'),
  });
}

export function buildBoardDecisionsAnchorPayload(decisions: readonly BoardDecisionV1[]): Readonly<{
  readonly schemaId: 'sunrey.civic_integrity.board_decisions.v1';
  readonly decisionDigests: readonly string[];
  readonly anchorDigest: string;
}> {
  const decisionDigests = Object.freeze(decisions.map((d) => d.decisionDigest).sort(compareCodeUnits));
  const anchorDigest = civicRecordDigest('sunrey/civic/board_decisions_anchor/v1', {
    schemaId: 'sunrey.civic_integrity.board_decisions.v1',
    decisionDigests,
  });
  return Object.freeze({
    schemaId: 'sunrey.civic_integrity.board_decisions.v1',
    decisionDigests,
    anchorDigest,
  });
}