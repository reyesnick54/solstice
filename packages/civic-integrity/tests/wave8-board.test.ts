import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { SUITE_SUNREY_ED25519_V1 } from '@solstice/security';

import { lintSkyReyCipSource } from '../../../tools/architectural-linter/src/skyrey-constitution.ts';
import type { CegBindsEdge } from '../src/graph/edges.ts';
import type { CegCommitmentNode, CegSubjectNode } from '../src/graph/nodes.ts';
import {
  buildBoardDecisionsAnchorBatch,
  boardDecisionsAnchorPayload,
  CIVIC_BOARD_DECISIONS_ANCHOR_SCHEMA,
} from '../src/measures/anchor.ts';
import {
  activeDecisions,
  boardDecisionBodyForSigning,
  boardMemberPublicKeyFromSeed,
  commitmentsInDomain,
  DEFAULT_METHODOLOGY_BOARD_QUORUM,
  domainOf,
  fixtureTaxonomyPayload,
  MethodologyBoardRegistry,
  recordMethodologyBoardGenesis,
  sealBoardDecision,
  signBoardDecisionApproval,
  type BoardDecisionV1,
  type MethodologyBoardMember,
} from '../src/measures/board.ts';
import {
  buildMeasureDomainTaxonomy,
  fixtureEvidenceWeightsPayload,
  PUBLICATION_ENABLED,
  validateMeasureDomainTaxonomyDomains,
} from '../src/measures/index.ts';
import { CIP_LAYER_DESCRIPTORS } from '../src/layers.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');
const AS_OF = asUtcInstant('2026-09-01T12:00:00.000Z');
const EFFECTIVE = asUtcInstant('2026-08-01T00:00:00.000Z');
const DECIDED = asUtcInstant('2026-08-15T00:00:00.000Z');

function seed(n: number): string {
  return n.toString(16).padStart(2, '0').repeat(32);
}

function member(id: string, staff: boolean, seedByte: number): MethodologyBoardMember {
  const memberKeyId = id;
  const publicKeyHex = boardMemberPublicKeyFromSeed(seed(seedByte), memberKeyId);
  return Object.freeze({
    memberKeyId,
    displayName: id,
    employingOrganisation: staff ? 'SunRey' : 'Partner Observatory',
    isSunReyStaff: staff,
    suiteId: SUITE_SUNREY_ED25519_V1,
    publicKeyHex,
  });
}

function genesisMembers(): MethodologyBoardMember[] {
  return [
    member('board.m1', true, 1),
    member('board.m2', true, 2),
    member('board.m3', false, 3),
    member('board.m4', false, 4),
    member('board.m5', false, 5),
  ];
}

function signWithMembers(
  partial: {
    readonly decisionId: string;
    readonly kind: BoardDecisionV1['kind'];
    readonly payload: BoardDecisionV1['payload'];
    readonly effectiveFrom: BoardDecisionV1['effectiveFrom'];
    readonly supersedes?: string;
    readonly decidedAt: BoardDecisionV1['decidedAt'];
    readonly recusals: readonly string[];
    readonly dissents: readonly string[];
  },
  signerIds: readonly { id: string; seedByte: number }[],
): BoardDecisionV1 {
  const body = boardDecisionBodyForSigning(partial);
  const approvals = signerIds.map(({ id, seedByte }) => {
    const fromGenesis = genesisMembers().find((x) => x.memberKeyId === id);
    const publicKeyHex = fromGenesis?.publicKeyHex ?? boardMemberPublicKeyFromSeed(seed(seedByte), id);
    return signBoardDecisionApproval(body, id, seed(seedByte), publicKeyHex);
  });
  return sealBoardDecision({ ...partial, approvals });
}

function setupRegistry(): MethodologyBoardRegistry {
  const registry = new MethodologyBoardRegistry();
  const genesis = recordMethodologyBoardGenesis({
    members: genesisMembers(),
    approvers: ['operator.alpha', 'operator.beta'],
  });
  assert.equal(genesis.quorumK, DEFAULT_METHODOLOGY_BOARD_QUORUM.quorumK);
  registry.initializeGenesis(genesis);
  return registry;
}

describe('Wave 8 methodology board (P8.1)', () => {
  it('registers L4_MEASURES in layer descriptors (ADR-0056)', () => {
    assert.ok(CIP_LAYER_DESCRIPTORS.L4_MEASURES);
    assert.equal(CIP_LAYER_DESCRIPTORS.L4_MEASURES.ordinal, 5);
    assert.ok(CIP_LAYER_DESCRIPTORS.L4_APPEND_LOG);
  });

  it('keeps publication disabled via PUBLICATION_ENABLED', () => {
    assert.equal(PUBLICATION_ENABLED, false);
  });

  it('requires two operator approvers for genesis', () => {
    assert.throws(() =>
      recordMethodologyBoardGenesis({
        members: genesisMembers(),
        approvers: ['only-one'],
      }),
    );
  });

  it('appends ADD_MEMBER decision with ed25519 quorum including non-SunRey staff', () => {
    const registry = setupRegistry();
    const newMember = member('board.m6', false, 6);
    const partial = {
      decisionId: 'dec.add.m6',
      kind: 'ADD_MEMBER' as const,
      payload: { member: newMember },
      effectiveFrom: EFFECTIVE,
      decidedAt: DECIDED,
      recusals: [] as string[],
      dissents: [] as string[],
    };
    const decision = signWithMembers(partial, [
      { id: 'board.m3', seedByte: 3 },
      { id: 'board.m4', seedByte: 4 },
      { id: 'board.m5', seedByte: 5 },
    ]);
    registry.appendDecision(decision);
    assert.ok(registry.activeMembers().some((m) => m.memberKeyId === 'board.m6'));
  });

  it('rejects quorum without a non-SunRey staff approver', () => {
    const registry = setupRegistry();
    const extraStaff = member('board.staff.3', true, 9);
    const addStaff = signWithMembers(
      {
        decisionId: 'dec.add.staff3',
        kind: 'ADD_MEMBER',
        payload: { member: extraStaff },
        effectiveFrom: EFFECTIVE,
        decidedAt: DECIDED,
        recusals: [],
        dissents: [],
      },
      [
        { id: 'board.m3', seedByte: 3 },
        { id: 'board.m4', seedByte: 4 },
        { id: 'board.m5', seedByte: 5 },
      ],
    );
    registry.appendDecision(addStaff);
    const staffOnly = signWithMembers(
      {
        decisionId: 'dec.staff.only',
        kind: 'APPROVE_EVIDENCE_WEIGHTS' as const,
        payload: fixtureEvidenceWeightsPayload(),
        effectiveFrom: EFFECTIVE,
        decidedAt: DECIDED,
        recusals: [],
        dissents: [],
      },
      [
        { id: 'board.m1', seedByte: 1 },
        { id: 'board.m2', seedByte: 2 },
        { id: 'board.staff.3', seedByte: 9 },
      ],
    );
    assert.throws(() => registry.appendDecision(staffOnly));
  });

  it('resolves activeDecisions with supersedes as-of effectiveFrom', () => {
    const registry = setupRegistry();
    const basePartial = {
      kind: 'ASSIGN_COMMITMENT_DOMAIN' as const,
      payload: { commitmentNodeId: 'commit.a', domainId: 'PUBLIC_FINANCE' },
      effectiveFrom: EFFECTIVE,
      decidedAt: DECIDED,
      recusals: [] as string[],
      dissents: [] as string[],
    };
    const d1 = signWithMembers({ ...basePartial, decisionId: 'assign.a.1' }, [
      { id: 'board.m3', seedByte: 3 },
      { id: 'board.m4', seedByte: 4 },
      { id: 'board.m5', seedByte: 5 },
    ]);
    registry.appendDecision(d1);
    const d2 = signWithMembers(
      {
        ...basePartial,
        decisionId: 'assign.a.2',
        supersedes: 'assign.a.1',
        payload: { commitmentNodeId: 'commit.a', domainId: 'TRANSPARENCY' },
        effectiveFrom: asUtcInstant('2026-09-01T00:00:00.000Z'),
      },
      [
        { id: 'board.m3', seedByte: 3 },
        { id: 'board.m4', seedByte: 4 },
        { id: 'board.m5', seedByte: 5 },
      ],
    );
    registry.appendDecision(d2);
    const before = domainOf('commit.a', registry.decisions(), asUtcInstant('2026-08-20T00:00:00.000Z'));
    const after = domainOf('commit.a', registry.decisions(), AS_OF);
    assert.equal(before, 'PUBLIC_FINANCE');
    assert.equal(after, 'TRANSPARENCY');
    assert.equal(activeDecisions('ASSIGN_COMMITMENT_DOMAIN', registry.decisions(), AS_OF).length, 1);
  });

  it('refuses political vocabulary in domain taxonomy', () => {
    assert.throws(() =>
      buildMeasureDomainTaxonomy({
        taxonomyId: 'bad',
        domains: [{ domainId: 'CAMPAIGN_FINANCE', label: 'X', description: 'Y' }],
      }),
    );
    const hit = validateMeasureDomainTaxonomyDomains([
      { domainId: 'OK', label: 'democrat metrics', description: 'z' },
    ]);
    assert.ok(hit?.includes('democrat'));
  });

  it('approves fixture taxonomy and assigns commitment domains on the CEG graph', () => {
    const registry = setupRegistry();
    const taxonomyDecision = signWithMembers(
      {
        decisionId: 'dec.taxonomy.fixture',
        kind: 'APPROVE_DOMAIN_TAXONOMY',
        payload: fixtureTaxonomyPayload(),
        effectiveFrom: EFFECTIVE,
        decidedAt: DECIDED,
        recusals: [],
        dissents: [],
      },
      [
        { id: 'board.m3', seedByte: 3 },
        { id: 'board.m4', seedByte: 4 },
        { id: 'board.m5', seedByte: 5 },
      ],
    );
    registry.appendDecision(taxonomyDecision);
    const assign = signWithMembers(
      {
        decisionId: 'dec.assign.1',
        kind: 'ASSIGN_COMMITMENT_DOMAIN',
        payload: { commitmentNodeId: 'node.commitment.1', domainId: 'STATISTICS' },
        effectiveFrom: EFFECTIVE,
        decidedAt: DECIDED,
        recusals: [],
        dissents: [],
      },
      [
        { id: 'board.m3', seedByte: 3 },
        { id: 'board.m4', seedByte: 4 },
        { id: 'board.m5', seedByte: 5 },
      ],
    );
    registry.appendDecision(assign);

    const subject: CegSubjectNode = Object.freeze({
      nodeId: 'node.subject.1',
      kind: 'SUBJECT',
      subjectType: 'INSTITUTION',
      institutionRef: 'institution:fixture',
      displayLabel: 'Fixture institution',
      legalReviewState: 'RESEARCH_REQUIRED',
      version: 0n,
      validTime: EFFECTIVE,
      knowableAt: EFFECTIVE,
      recordedAt: EFFECTIVE,
    });
    const commitment: CegCommitmentNode = Object.freeze({
      nodeId: 'node.commitment.1',
      kind: 'COMMITMENT',
      commitmentRef: 'commitment:fixture-1',
      subjectNodeId: subject.nodeId,
      instrumentNodeId: 'node.instrument.1',
      predicate: Object.freeze({ predicateId: 'cip.predicate.fixture/v1', schemaVersion: '1' }),
      unit: Object.freeze({ unitId: 'unit.fixture', dimension: 'count' }),
      targetValueMinor: 1n,
      deadline: AS_OF,
      scope: 'fixture',
      byteSpanRefs: Object.freeze([
        Object.freeze({
          snapshotId: 'snap.fixture',
          offset: 0n,
          length: 1n,
          contentSha256: 'b'.repeat(64),
        }),
      ]),
      description: 'Fixture commitment',
      legalReviewState: 'RESEARCH_REQUIRED',
      version: 0n,
      validTime: EFFECTIVE,
      knowableAt: EFFECTIVE,
      recordedAt: EFFECTIVE,
    });
    const binds: CegBindsEdge = {
      edgeId: 'edge.binds.1',
      kind: 'BINDS',
      version: 1n,
      validTime: EFFECTIVE,
      knowableAt: EFFECTIVE,
      recordedAt: EFFECTIVE,
      fromNodeId: commitment.nodeId,
      toNodeId: subject.nodeId,
    };
    const listed = commitmentsInDomain(
      subject.nodeId,
      'STATISTICS',
      [subject, commitment],
      [binds],
      registry.decisions(),
      AS_OF,
    );
    assert.deepEqual(listed, ['node.commitment.1']);
  });

  it('builds deterministic board decision anchor batches', () => {
    const registry = setupRegistry();
    const digests = registry.decisions().map((d) => d.decisionDigest);
    const batch = buildBoardDecisionsAnchorBatch({
      batchId: 'batch.fixture.1',
      decisionDigests: digests.length ? digests : ['a'.repeat(64)],
      vaultRecordHash: '',
      anchoredAtUtc: '2026-09-01T00:00:00.000Z',
    });
    const batch2 = buildBoardDecisionsAnchorBatch({
      batchId: 'batch.fixture.1',
      decisionDigests: digests.length ? digests : ['a'.repeat(64)],
      vaultRecordHash: '',
      anchoredAtUtc: '2026-09-01T00:00:00.000Z',
    });
    assert.equal(batch.batchRoot, batch2.batchRoot);
    assert.equal(batch.schemaId, CIVIC_BOARD_DECISIONS_ANCHOR_SCHEMA);
    const anchor = boardDecisionsAnchorPayload(batch);
    assert.equal(anchor.schemaId, CIVIC_BOARD_DECISIONS_ANCHOR_SCHEMA);
  });

  it('supports REMOVE_MEMBER and placeholder lens decision kinds', () => {
    const registry = setupRegistry();
    const remove = signWithMembers(
      {
        decisionId: 'dec.remove.m5',
        kind: 'REMOVE_MEMBER',
        payload: { memberKeyId: 'board.m5' },
        effectiveFrom: EFFECTIVE,
        decidedAt: DECIDED,
        recusals: [],
        dissents: [],
      },
      [
        { id: 'board.m3', seedByte: 3 },
        { id: 'board.m4', seedByte: 4 },
        { id: 'board.m2', seedByte: 2 },
      ],
    );
    registry.appendDecision(remove);
    assert.ok(!registry.activeMembers().some((m) => m.memberKeyId === 'board.m5'));

    const lensKinds = [
      { kind: 'APPROVE_LENS_VERSION' as const, payload: { lensId: 'l1', version: '1' } },
      { kind: 'RETIRE_LENS_VERSION' as const, payload: { lensId: 'l1', version: '1' } },
      { kind: 'SET_DEFAULT_LENS' as const, payload: { lensId: 'l1' } },
      { kind: 'SET_PUBLICATION_THRESHOLDS' as const, payload: { thresholdSetId: 't1', minEvidenceCount: 3 } },
      { kind: 'RECORD_ERRATUM' as const, payload: { erratumId: 'e1', correctsDecisionId: 'dec.remove.m5', summary: 'note' } },
    ];
    for (const [idx, row] of lensKinds.entries()) {
      const decision = signWithMembers(
        {
          decisionId: `dec.misc.${idx}`,
          kind: row.kind,
          payload: row.payload,
          effectiveFrom: EFFECTIVE,
          decidedAt: DECIDED,
          recusals: [],
          dissents: [],
        },
        [
          { id: 'board.m3', seedByte: 3 },
          { id: 'board.m4', seedByte: 4 },
          { id: 'board.m2', seedByte: 2 },
        ],
      );
      registry.appendDecision(decision);
    }
  });

  it('passes CIP source lint for measures board module', () => {
    const rel = 'packages/civic-integrity/src/measures/board.ts';
    const source = readFileSync(join(REPO_ROOT, rel), 'utf8');
    const findings = lintSkyReyCipSource(rel, source, REPO_ROOT);
    assert.equal(findings.length, 0, findings.map((f) => f.message).join('\n'));
  });
});