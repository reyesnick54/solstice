/**
 * Methodology board — append-only registry and BoardDecision v1 (P8.1).
 */

import type { UtcInstant } from '@solstice/domain';
import {
  createDefaultCryptoSuiteRegistry,
  createSecurityProviderCatalog,
  SUITE_SUNREY_ED25519_V1,
} from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { CegEdge } from '../graph/edges.ts';
import type { CegNode } from '../graph/nodes.ts';
import { buildCegGraphSnapshot, queryCegEdges, queryCegNodes } from '../graph/query.ts';
import { compareUtcInstant } from '../graph/time.ts';
import {
  buildMeasureDomainTaxonomy,
  measureDomainTaxonomyDigest,
  type MeasureDomainTaxonomyV1,
  validateMeasureDomainTaxonomyDomains,
} from './domain.ts';

export const BOARD_DECISION_SCHEMA = 'cip.board_decision.v1' as const;
export const BOARD_DECISION_HASH_DOMAIN = 'sunrey/civic/board_decision/v1' as const;

export const DEFAULT_METHODOLOGY_BOARD_QUORUM = Object.freeze({
  quorumK: 3,
  quorumN: 5,
  minNonSunReyStaffInQuorum: 1,
});

export type MethodologyBoardMember = Readonly<{
  readonly memberKeyId: string;
  readonly displayName: string;
  readonly employingOrganisation: string;
  readonly isSunReyStaff: boolean;
  readonly suiteId: string;
  readonly publicKeyHex: string;
}>;

export type MethodologyBoardGenesisV1 = Readonly<{
  readonly schemaVersion: 'cip.methodology_board_genesis.v1';
  readonly members: readonly MethodologyBoardMember[];
  readonly quorumK: number;
  readonly quorumN: number;
  readonly minNonSunReyStaffInQuorum: number;
  readonly approvers: readonly string[];
  readonly genesisDigest: string;
}>;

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

export type AddMemberPayload = Readonly<{ readonly member: MethodologyBoardMember }>;
export type RemoveMemberPayload = Readonly<{ readonly memberKeyId: string }>;
export type ApproveDomainTaxonomyPayload = Readonly<{ readonly taxonomy: MeasureDomainTaxonomyV1 }>;
export type CommitmentDomainAssignmentPayload = Readonly<{
  readonly commitmentNodeId: string;
  readonly domainId: string;
}>;
export const EVIDENCE_WEIGHT_STATES = ['CORROBORATED', 'SOURCE_ATTESTED', 'SCHEMA_VALID', 'HELD'] as const;
export type EvidenceWeightState = (typeof EVIDENCE_WEIGHT_STATES)[number];

export type ApproveEvidenceWeightsPayload = Readonly<{
  readonly weightsId: string;
  readonly version: string;
  readonly weights: Readonly<Record<EvidenceWeightState, bigint>>;
}>;
export type SetPublicationThresholdsPayload = Readonly<{ readonly thresholdSetId: string; readonly minEvidenceCount: number }>;
export type ApproveLensVersionPayload = Readonly<{ readonly lensId: string; readonly version: string }>;
export type RetireLensVersionPayload = Readonly<{ readonly lensId: string; readonly version: string }>;
export type SetDefaultLensPayload = Readonly<{ readonly lensId: string }>;
export type RecordErratumPayload = Readonly<{ readonly erratumId: string; readonly correctsDecisionId: string; readonly summary: string }>;

export type BoardDecisionPayload =
  | AddMemberPayload
  | RemoveMemberPayload
  | ApproveDomainTaxonomyPayload
  | CommitmentDomainAssignmentPayload
  | ApproveEvidenceWeightsPayload
  | SetPublicationThresholdsPayload
  | ApproveLensVersionPayload
  | RetireLensVersionPayload
  | SetDefaultLensPayload
  | RecordErratumPayload;

export type BoardDecisionApproval = Readonly<{
  readonly memberKeyId: string;
  readonly signatureHex: string;
}>;

export type BoardDecisionV1 = Readonly<{
  readonly schemaVersion: typeof BOARD_DECISION_SCHEMA;
  readonly decisionId: string;
  readonly kind: BoardDecisionKind;
  readonly payload: BoardDecisionPayload;
  readonly payloadDigest: string;
  readonly effectiveFrom: UtcInstant;
  readonly supersedes?: string;
  readonly decidedAt: UtcInstant;
  readonly approvals: readonly BoardDecisionApproval[];
  readonly recusals: readonly string[];
  readonly dissents: readonly string[];
  readonly decisionDigest: string;
}>;

export type MethodologyBoardRegistryEvent = Readonly<
  | { readonly sequence: number; readonly kind: 'GENESIS'; readonly genesis: MethodologyBoardGenesisV1; readonly eventDigest: string }
  | { readonly sequence: number; readonly kind: 'DECISION'; readonly decision: BoardDecisionV1; readonly eventDigest: string }
>;

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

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

export function boardMemberPublicKeyFromSeed(seedHex: string, memberKeyId: string): string {
  const { provider, suiteId } = signatureProvider();
  const derived = provider.fromSeed(seedHex, 'TRANSACTION_SIGNING', suiteId as never, memberKeyId);
  if (!derived.ok) {
    throw new TypeError(derived.error.message);
  }
  return derived.value.publicKey.publicKeyHex;
}

export function boardDecisionPayloadDigest(kind: BoardDecisionKind, payload: BoardDecisionPayload): string {
  switch (kind) {
    case 'ADD_MEMBER': {
      const p = payload as AddMemberPayload;
      return civicRecordDigest('sunrey/civic/board_decision/v1', {
        kind,
        payload: { member: { ...p.member } },
      });
    }
    case 'REMOVE_MEMBER':
      return civicRecordDigest('sunrey/civic/board_decision/v1', {
        kind,
        payload: { memberKeyId: (payload as RemoveMemberPayload).memberKeyId },
      });
    case 'APPROVE_DOMAIN_TAXONOMY': {
      const p = payload as ApproveDomainTaxonomyPayload;
      return measureDomainTaxonomyDigest(p.taxonomy);
    }
    case 'ASSIGN_COMMITMENT_DOMAIN': {
      const p = payload as CommitmentDomainAssignmentPayload;
      return civicRecordDigest('sunrey/civic/measure/commitment_domain_assignment/v1', {
        commitmentNodeId: p.commitmentNodeId,
        domainId: p.domainId,
      });
    }
    case 'APPROVE_EVIDENCE_WEIGHTS': {
      const p = payload as ApproveEvidenceWeightsPayload;
      return civicRecordDigest('sunrey/civic/board_decision/v1', {
        kind,
        payload: {
          weightsId: p.weightsId,
          version: p.version,
          weights: Object.fromEntries(
            EVIDENCE_WEIGHT_STATES.map((state) => [state, p.weights[state].toString(10)]),
          ),
        },
      });
    }
    case 'SET_PUBLICATION_THRESHOLDS':
    case 'APPROVE_LENS_VERSION':
    case 'RETIRE_LENS_VERSION':
    case 'SET_DEFAULT_LENS':
    case 'RECORD_ERRATUM':
      return civicRecordDigest('sunrey/civic/board_decision/v1', { kind, payload });
    default: {
      const _exhaustive: never = kind;
      throw new TypeError(`unknown kind ${_exhaustive}`);
    }
  }
}

export function boardDecisionSigningDigest(input: Omit<BoardDecisionV1, 'approvals' | 'decisionDigest' | 'schemaVersion'>): string {
  return civicRecordDigest(BOARD_DECISION_HASH_DOMAIN, {
    decisionId: input.decisionId,
    kind: input.kind,
    payloadDigest: input.payloadDigest,
    effectiveFrom: requireCanonicalCegUtcInstant(input.effectiveFrom),
    supersedes: input.supersedes === undefined ? null : input.supersedes,
    decidedAt: requireCanonicalCegUtcInstant(input.decidedAt),
    recusals: [...input.recusals].sort(compareCodeUnits),
    dissents: [...input.dissents].sort(compareCodeUnits),
  });
}

export function sealBoardDecision(input: {
  readonly decisionId: string;
  readonly kind: BoardDecisionKind;
  readonly payload: BoardDecisionPayload;
  readonly effectiveFrom: UtcInstant;
  readonly supersedes?: string;
  readonly decidedAt: UtcInstant;
  readonly approvals: readonly BoardDecisionApproval[];
  readonly recusals?: readonly string[];
  readonly dissents?: readonly string[];
}): BoardDecisionV1 {
  const payloadDigest = boardDecisionPayloadDigest(input.kind, input.payload);
  const recusals = Object.freeze([...new Set((input.recusals ?? []).filter(Boolean))].sort(compareCodeUnits));
  const dissents = Object.freeze([...new Set((input.dissents ?? []).filter(Boolean))].sort(compareCodeUnits));
  const partial: Parameters<typeof boardDecisionSigningDigest>[0] = {
    decisionId: input.decisionId,
    kind: input.kind,
    payload: input.payload,
    payloadDigest,
    effectiveFrom: requireCanonicalCegUtcInstant(input.effectiveFrom),
    decidedAt: requireCanonicalCegUtcInstant(input.decidedAt),
    recusals,
    dissents,
    ...(input.supersedes !== undefined ? { supersedes: input.supersedes } : {}),
  };
  const decisionDigest = boardDecisionSigningDigest(partial);
  const sealed: BoardDecisionV1 = {
    schemaVersion: BOARD_DECISION_SCHEMA,
    decisionId: partial.decisionId,
    kind: partial.kind,
    payload: partial.payload,
    payloadDigest: partial.payloadDigest,
    effectiveFrom: partial.effectiveFrom,
    decidedAt: partial.decidedAt,
    recusals: partial.recusals,
    dissents: partial.dissents,
    approvals: Object.freeze(input.approvals.map((a) => Object.freeze({ ...a }))),
    decisionDigest,
    ...(partial.supersedes !== undefined ? { supersedes: partial.supersedes } : {}),
  };
  return Object.freeze(sealed);
}

export function boardDecisionBodyForSigning(input: {
  readonly decisionId: string;
  readonly kind: BoardDecisionKind;
  readonly payload: BoardDecisionPayload;
  readonly effectiveFrom: UtcInstant;
  readonly supersedes?: string;
  readonly decidedAt: UtcInstant;
  readonly recusals: readonly string[];
  readonly dissents: readonly string[];
}): Omit<BoardDecisionV1, 'approvals' | 'decisionDigest' | 'schemaVersion'> {
  const payloadDigest = boardDecisionPayloadDigest(input.kind, input.payload);
  const body: Parameters<typeof boardDecisionSigningDigest>[0] = {
    decisionId: input.decisionId,
    kind: input.kind,
    payload: input.payload,
    payloadDigest,
    effectiveFrom: requireCanonicalCegUtcInstant(input.effectiveFrom),
    decidedAt: requireCanonicalCegUtcInstant(input.decidedAt),
    recusals: Object.freeze([...input.recusals]),
    dissents: Object.freeze([...input.dissents]),
    ...(input.supersedes !== undefined ? { supersedes: input.supersedes } : {}),
  };
  return Object.freeze(body);
}

export function signBoardDecisionApproval(
  decision: Omit<BoardDecisionV1, 'approvals' | 'decisionDigest' | 'schemaVersion'>,
  memberKeyId: string,
  seedHex: string,
  publicKeyHex: string,
): BoardDecisionApproval {
  const digest = boardDecisionSigningDigest(decision);
  const { provider } = signatureProvider();
  const message = Buffer.from(digest, 'hex');
  const signed = provider.signRaw(seedHex, publicKeyHex, message);
  if (!signed.ok) {
    throw new TypeError(signed.error.message);
  }
  return Object.freeze({ memberKeyId, signatureHex: signed.value.toString('hex') });
}

function validatePayload(kind: BoardDecisionKind, payload: BoardDecisionPayload): void {
  if (kind === 'APPROVE_DOMAIN_TAXONOMY') {
    const taxonomy = (payload as ApproveDomainTaxonomyPayload).taxonomy;
    const refusal = validateMeasureDomainTaxonomyDomains(taxonomy.domains);
    if (refusal) {
      throw new Error(`domain taxonomy refused: ${refusal}`);
    }
    if (measureDomainTaxonomyDigest(taxonomy) !== taxonomy.taxonomyDigest) {
      throw new Error('domain taxonomy digest mismatch');
    }
  }
  if (kind === 'ADD_MEMBER') {
    const member = (payload as AddMemberPayload).member;
    if (member.suiteId !== SUITE_SUNREY_ED25519_V1 || !/^[0-9a-f]{64}$/u.test(member.publicKeyHex)) {
      throw new Error('board member needs a sunrey-ed25519-v1 public key');
    }
  }
  if (kind === 'APPROVE_EVIDENCE_WEIGHTS') {
    const weights = (payload as ApproveEvidenceWeightsPayload).weights;
    for (const state of EVIDENCE_WEIGHT_STATES) {
      if (weights[state] < 0n) {
        throw new Error(`evidence weight for ${state} must be non-negative`);
      }
    }
  }
}

function verifyDecisionSignatures(decision: BoardDecisionV1, members: ReadonlyMap<string, MethodologyBoardMember>): void {
  if (decision.decisionDigest !== boardDecisionSigningDigest(decision)) {
    throw new Error('board decision digest mismatch');
  }
  if (decision.payloadDigest !== boardDecisionPayloadDigest(decision.kind, decision.payload)) {
    throw new Error('board decision payload digest mismatch');
  }
  const { provider } = signatureProvider();
  const message = Buffer.from(decision.decisionDigest, 'hex');
  for (const approval of decision.approvals) {
    const member = members.get(approval.memberKeyId);
    if (!member) {
      throw new Error(`unknown approving member ${approval.memberKeyId}`);
    }
    const ok = provider.verifyRaw(member.publicKeyHex, message, approval.signatureHex).ok;
    if (!ok) {
      throw new Error(`invalid signature for ${approval.memberKeyId}`);
    }
  }
}

function assertQuorum(input: {
  readonly decision: BoardDecisionV1;
  readonly members: ReadonlyMap<string, MethodologyBoardMember>;
  readonly quorumK: number;
  readonly quorumN: number;
  readonly minNonSunReyStaffInQuorum: number;
}): void {
  const recused = new Set(input.decision.recusals);
  const active = [...input.members.keys()].filter((id) => !recused.has(id));
  const approverIds = new Set(input.decision.approvals.map((a) => a.memberKeyId));
  for (const id of approverIds) {
    if (recused.has(id)) {
      throw new Error('recused member cannot approve');
    }
    if (!input.members.has(id)) {
      throw new Error(`approver ${id} is not an active member`);
    }
  }
  if (approverIds.size < input.quorumK) {
    throw new Error(`board decision needs quorum ${input.quorumK}`);
  }
  let nonStaff = 0;
  for (const id of approverIds) {
    if (!input.members.get(id)!.isSunReyStaff) {
      nonStaff += 1;
    }
  }
  if (nonStaff < input.minNonSunReyStaffInQuorum) {
    throw new Error(`quorum needs at least ${input.minNonSunReyStaffInQuorum} non-SunRey staff approver`);
  }
}

export function recordMethodologyBoardGenesis(input: {
  readonly members: readonly MethodologyBoardMember[];
  readonly approvers: readonly string[];
  readonly quorumK?: number;
  readonly quorumN?: number;
  readonly minNonSunReyStaffInQuorum?: number;
}): MethodologyBoardGenesisV1 {
  const approvers = [...new Set(input.approvers.filter((id) => id.length > 0))].sort(compareCodeUnits);
  if (approvers.length < 2) {
    throw new Error('methodology board genesis requires two distinct operator approvers');
  }
  const quorumK = input.quorumK ?? DEFAULT_METHODOLOGY_BOARD_QUORUM.quorumK;
  const quorumN = input.quorumN ?? DEFAULT_METHODOLOGY_BOARD_QUORUM.quorumN;
  const minNonSunReyStaffInQuorum =
    input.minNonSunReyStaffInQuorum ?? DEFAULT_METHODOLOGY_BOARD_QUORUM.minNonSunReyStaffInQuorum;
  const members = Object.freeze(
    [...input.members]
      .map((m) => Object.freeze({ ...m }))
      .sort((a, b) => a.memberKeyId.localeCompare(b.memberKeyId)),
  );
  if (members.length !== quorumN) {
    throw new Error(`testnet genesis expects ${quorumN} members`);
  }
  for (const member of members) {
    if (member.suiteId !== SUITE_SUNREY_ED25519_V1) {
      throw new Error('genesis members must use sunrey-ed25519-v1');
    }
  }
  const genesisDigest = civicRecordDigest('sunrey/civic/methodology_board_genesis/v1', {
    members,
    quorumK,
    quorumN,
    minNonSunReyStaffInQuorum,
    approvers,
  });
  return Object.freeze({
    schemaVersion: 'cip.methodology_board_genesis.v1',
    members,
    quorumK,
    quorumN,
    minNonSunReyStaffInQuorum,
    approvers,
    genesisDigest,
  });
}

/** Governed append-only methodology board registry. */
export class MethodologyBoardRegistry {
  private readonly log: MethodologyBoardRegistryEvent[] = [];
  private readonly members = new Map<string, MethodologyBoardMember>();
  private genesis: MethodologyBoardGenesisV1 | undefined;
  private quorumK: number = DEFAULT_METHODOLOGY_BOARD_QUORUM.quorumK;
  private quorumN: number = DEFAULT_METHODOLOGY_BOARD_QUORUM.quorumN;
  private minNonSunReyStaffInQuorum: number = DEFAULT_METHODOLOGY_BOARD_QUORUM.minNonSunReyStaffInQuorum;

  initializeGenesis(genesis: MethodologyBoardGenesisV1): MethodologyBoardRegistryEvent {
    if (this.genesis) {
      throw new Error('methodology board genesis already recorded');
    }
    this.genesis = genesis;
    this.quorumK = genesis.quorumK;
    this.quorumN = genesis.quorumN;
    this.minNonSunReyStaffInQuorum = genesis.minNonSunReyStaffInQuorum;
    for (const member of genesis.members) {
      this.members.set(member.memberKeyId, member);
    }
    const sequence = this.log.length;
    const eventDigest = civicRecordDigest('sunrey/civic/methodology_board_registry_event/v1', {
      sequence,
      kind: 'GENESIS',
      genesisDigest: genesis.genesisDigest,
      prev: sequence === 0 ? '0'.repeat(64) : this.log[sequence - 1]!.eventDigest,
    });
    const event = Object.freeze({ sequence, kind: 'GENESIS' as const, genesis, eventDigest });
    this.log.push(event);
    return event;
  }

  appendDecision(decision: BoardDecisionV1): MethodologyBoardRegistryEvent {
    if (!this.genesis) {
      throw new Error('genesis must be recorded before decisions');
    }
    validatePayload(decision.kind, decision.payload);
    verifyDecisionSignatures(decision, this.members);
    assertQuorum({
      decision,
      members: this.members,
      quorumK: this.quorumK,
      quorumN: this.quorumN,
      minNonSunReyStaffInQuorum: this.minNonSunReyStaffInQuorum,
    });
    if (decision.kind === 'ADD_MEMBER') {
      const member = (decision.payload as AddMemberPayload).member;
      if (this.members.has(member.memberKeyId)) {
        throw new Error(`member ${member.memberKeyId} already active`);
      }
      this.members.set(member.memberKeyId, member);
    } else if (decision.kind === 'REMOVE_MEMBER') {
      const id = (decision.payload as RemoveMemberPayload).memberKeyId;
      if (!this.members.delete(id)) {
        throw new Error(`member ${id} is not active`);
      }
    }
    const sequence = this.log.length;
    const eventDigest = civicRecordDigest('sunrey/civic/methodology_board_registry_event/v1', {
      sequence,
      kind: 'DECISION',
      decisionDigest: decision.decisionDigest,
      prev: this.log[sequence - 1]!.eventDigest,
    });
    const event = Object.freeze({ sequence, kind: 'DECISION' as const, decision, eventDigest });
    this.log.push(event);
    return event;
  }

  activeMembers(): readonly MethodologyBoardMember[] {
    return Object.freeze([...this.members.values()].sort((a, b) => a.memberKeyId.localeCompare(b.memberKeyId)));
  }

  decisions(): readonly BoardDecisionV1[] {
    return Object.freeze(
      this.log.filter((e): e is Extract<MethodologyBoardRegistryEvent, { kind: 'DECISION' }> => e.kind === 'DECISION').map((e) => e.decision),
    );
  }

  events(): readonly MethodologyBoardRegistryEvent[] {
    return Object.freeze([...this.log]);
  }
}

export function activeDecisions(
  kind: BoardDecisionKind,
  decisions: readonly BoardDecisionV1[],
  asOf: UtcInstant,
): readonly BoardDecisionV1[] {
  const at = requireCanonicalCegUtcInstant(asOf);
  const eligible = decisions.filter(
    (d) => d.kind === kind && compareUtcInstant(d.effectiveFrom, at) <= 0,
  );
  const byId = new Map(eligible.map((d) => [d.decisionId, d]));
  const superseded = new Set<string>();
  for (const d of eligible) {
    if (d.supersedes && byId.has(d.supersedes)) {
      superseded.add(d.supersedes);
    }
  }
  return Object.freeze(
    eligible
      .filter((d) => !superseded.has(d.decisionId))
      .sort((a, b) => a.decisionId.localeCompare(b.decisionId)),
  );
}

export function domainOf(
  commitmentNodeId: string,
  decisions: readonly BoardDecisionV1[],
  asOf: UtcInstant,
): string | undefined {
  const assignments = activeDecisions('ASSIGN_COMMITMENT_DOMAIN', decisions, asOf);
  let found: string | undefined;
  for (const d of assignments) {
    const p = d.payload as CommitmentDomainAssignmentPayload;
    if (p.commitmentNodeId === commitmentNodeId) {
      found = p.domainId;
    }
  }
  return found;
}

export function commitmentsInDomain(
  subjectNodeId: string,
  domainId: string,
  nodes: readonly CegNode[],
  edges: readonly CegEdge[],
  decisions: readonly BoardDecisionV1[],
  asOf: UtcInstant,
  mode: 'asKnown' | 'asPublished' | 'validAt' = 'asKnown',
): readonly string[] {
  const snapshot = buildCegGraphSnapshot({
    mode,
    at: asOf,
    nodes: queryCegNodes(nodes, mode, asOf),
    edges: queryCegEdges(edges, mode, asOf),
  });
  const commitmentIds = new Set(
    snapshot.nodes.filter((n) => n.kind === 'COMMITMENT').map((n) => n.nodeId),
  );
  const boundToSubject = new Set<string>();
  for (const edge of snapshot.edges) {
    if (edge.kind === 'BINDS' && commitmentIds.has(edge.fromNodeId) && edge.toNodeId === subjectNodeId) {
      boundToSubject.add(edge.fromNodeId);
    }
  }
  const out: string[] = [];
  for (const commitmentNodeId of [...boundToSubject].sort()) {
    if (domainOf(commitmentNodeId, decisions, asOf) === domainId) {
      out.push(commitmentNodeId);
    }
  }
  return Object.freeze(out);
}

export function buildApproveDomainTaxonomyPayload(taxonomy: MeasureDomainTaxonomyV1): ApproveDomainTaxonomyPayload {
  return Object.freeze({ taxonomy });
}

/** Convenience for tests — taxonomy built from fixture ids. */
export function fixtureTaxonomyPayload(): ApproveDomainTaxonomyPayload {
  return buildApproveDomainTaxonomyPayload(
    buildMeasureDomainTaxonomy({
      taxonomyId: 'fixture.testnet.v1',
      domains: [
        { domainId: 'PUBLIC_FINANCE', label: 'Public finance', description: 'Budgets and fiscal reporting.' },
        { domainId: 'TRANSPARENCY', label: 'Transparency', description: 'Record access.' },
        { domainId: 'STATISTICS', label: 'Statistics', description: 'Official stats.' },
      ],
    }),
  );
}