import assert from 'node:assert/strict';
import { createHash, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { describe, it } from 'node:test';

import {
  CAPABILITY_ACTIVATION_TIME_LOCK_MS,
  CAPABILITY_APPROVER_ROLES,
  PRODUCTION_CAPABILITY_EVIDENCE_BINDING,
  assertEnvVarAloneCannotActivateCapabilities,
  buildCapabilityApprovalMessage,
  createCapabilityActivationStore,
  getCapabilityActivationRecord,
  initialCapabilityActivationRecord,
  isLiveCapabilityActive,
  LIVE_CAPABILITY_REGISTRY,
  productionCapabilityActivationStore,
  requiredApprovalRoles,
  resolveLiveCapabilities,
  transitionCapabilityActivation,
  type ApproverDirectoryEntry,
  type CapabilityEvidenceDigests,
  type ProductionEvidenceBinding,
} from '@solstice/config';

const SKYREY_IDS = [
  'skyrey-native-asset-mainnet',
  'skyrey-exchange-live-trading',
  'skyrey-custody-live',
  'skyrey-civic-source-connectors',
  'skyrey-integrity-api-paid-access',
  'skyrey-testimony-vault',
] as const;

const DIGEST = (label: string): string => createHash('sha256').update(label, 'utf8').digest('hex');

function syntheticEvidenceBinding(): ProductionEvidenceBinding {
  return Object.freeze({
    goReportDecision: 'GO',
    goReportDigest: DIGEST('go'),
    counselPackDigest: DIGEST('counsel'),
    auditPackageDigest: DIGEST('audit'),
    auditOpenCriticalHighCount: 0,
    licenseReferenceDigest: DIGEST('licence'),
  });
}

function syntheticEvidence(): CapabilityEvidenceDigests {
  const binding = syntheticEvidenceBinding();
  return Object.freeze({
    licenseReferenceDigest: binding.licenseReferenceDigest!,
    counselPackDigest: binding.counselPackDigest,
    auditPackageDigest: binding.auditPackageDigest,
    goReportDigest: binding.goReportDigest,
    auditOpenCriticalHighCount: 0,
  });
}

type TestApprover = ApproverDirectoryEntry & {
  readonly privateKey: ReturnType<typeof generateKeyPairSync>['privateKey'];
};

function ed25519PublicKeyHex(publicKey: ReturnType<typeof generateKeyPairSync>['publicKey']): string {
  const spki = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
  return spki.subarray(spki.length - 32).toString('hex');
}

function makeApprover(input: {
  readonly approverId: string;
  readonly role: (typeof CAPABILITY_APPROVER_ROLES)[number];
}): TestApprover {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return Object.freeze({
    approverId: input.approverId,
    roles: Object.freeze([input.role]),
    publicKeyHex: ed25519PublicKeyHex(publicKey),
    notBeforeUtc: '2020-01-01T00:00:00.000Z',
    notAfterUtc: null,
    revoked: false,
    privateKey,
  });
}

function signApproval(input: {
  readonly capabilityId: string;
  readonly evidence: CapabilityEvidenceDigests;
  readonly approver: TestApprover;
  readonly atUtc: string;
}) {
  const message = buildCapabilityApprovalMessage({
    capabilityId: input.capabilityId,
    targetState: 'APPROVED',
    evidenceDigests: input.evidence,
  });
  const signature = sign(null, Buffer.from(message), input.approver.privateKey);
  return Object.freeze({
    approverId: input.approver.approverId,
    role: input.approver.roles[0]!,
    publicKeyHex: input.approver.publicKeyHex,
    signatureHex: signature.toString('hex'),
    signedAtUtc: input.atUtc,
  });
}

const verifyEd25519 = (publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean => {
  const key = createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(publicKey).toString('base64url') },
    format: 'jwk',
  });
  return verify(null, Buffer.from(message), key, Buffer.from(signature));
};

function advanceToApproved(capabilityId: string, fundsClass: 'CUSTOMER_FUNDS' | 'COMPANY_TREASURY') {
  const capability = LIVE_CAPABILITY_REGISTRY.find((row) => row.id === capabilityId);
  assert.ok(capability);
  const binding = syntheticEvidenceBinding();
  const evidence = syntheticEvidence();
  const roles = requiredApprovalRoles(fundsClass);
  const approvers = roles.map((role, index) => makeApprover({ approverId: `human_${role}_${index}`, role }));
  const directory = approvers.map(({ privateKey: _omit, ...entry }) => entry);

  let record = initialCapabilityActivationRecord(capabilityId);
  let result = transitionCapabilityActivation({
    record,
    action: { type: 'ASSEMBLE_EVIDENCE', evidenceDigests: evidence },
    capability,
    evidenceBinding: binding,
  });
  assert.equal(result.ok, true);
  record = result.ok ? result.record : record;

  result = transitionCapabilityActivation({
    record,
    action: {
      type: 'SUBMIT_FOR_REVIEW',
      proposerId: 'human_proposer',
      atUtc: '2026-01-01T00:00:00.000Z',
      actor: { actorId: 'human_proposer', kind: 'HUMAN' },
    },
    capability,
  });
  assert.equal(result.ok, true);
  record = result.ok ? result.record : record;

  for (const approver of approvers) {
    const approval = signApproval({
      capabilityId,
      evidence,
      approver,
      atUtc: '2026-01-01T01:00:00.000Z',
    });
    result = transitionCapabilityActivation({
      record,
      action: { type: 'RECORD_APPROVAL', approval, directory, verifyEd25519 },
      capability,
    });
    assert.equal(result.ok, true);
    record = result.ok ? result.record : record;
  }
  assert.equal(record.state, 'APPROVED');
  return { record, directory, capability, evidence, approvers };
}

describe('P11.7 — capability activation state machine', () => {
  it('production evidence binding cannot assemble evidence in this repository', () => {
    const cap = LIVE_CAPABILITY_REGISTRY.find((row) => row.id === 'helios.venue.kraken_spot');
    assert.ok(cap);
    const result = transitionCapabilityActivation({
      record: initialCapabilityActivationRecord(cap.id),
      action: { type: 'ASSEMBLE_EVIDENCE', evidenceDigests: syntheticEvidence() },
      capability: cap,
      evidenceBinding: PRODUCTION_CAPABILITY_EVIDENCE_BINDING,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'PRODUCTION_EVIDENCE_UNAVAILABLE');
  });

  it('environment variables alone do not activate capabilities', () => {
    assert.doesNotThrow(() => assertEnvVarAloneCannotActivateCapabilities());
    const env = {
      SUNREY_LIVE_CAPABILITIES: 'helios.venue.kraken_spot',
      SUNREY_LIVE_AUTHORIZED_BY: 'Nick, 2026-12-20',
    };
    assert.equal(isLiveCapabilityActive('helios.venue.kraken_spot', env), false);
    const resolution = resolveLiveCapabilities(env);
    assert.equal(resolution.active.size, 0);
    assert.deepEqual(resolution.refused[0]?.reason, 'ACTIVATION_STATE_MACHINE_INACTIVE');
  });

  it('happy path reaches ACTIVE only with synthetic binding, approvals, and elapsed time lock', () => {
    const capabilityId = 'helios.venue.alpaca_paper';
    const { record, directory, capability, evidence } = advanceToApproved(capabilityId, 'COMPANY_TREASURY');

    let current = record;
    let result = transitionCapabilityActivation({
      record: current,
      action: {
        type: 'SCHEDULE',
        atUtc: '2026-01-02T00:00:00.000Z',
        actor: { actorId: 'human_scheduler', kind: 'HUMAN' },
      },
      capability,
    });
    assert.equal(result.ok, true);
    current = result.ok ? result.record : current;

    result = transitionCapabilityActivation({
      record: current,
      action: {
        type: 'ACTIVATE',
        atUtc: '2026-01-02T01:00:00.000Z',
        actor: { actorId: 'human_scheduler', kind: 'HUMAN' },
      },
      capability,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'TIME_LOCK_NOT_ELAPSED');

    const activateAt = new Date(Date.parse('2026-01-02T00:00:00.000Z') + CAPABILITY_ACTIVATION_TIME_LOCK_MS + 1000);
    result = transitionCapabilityActivation({
      record: current,
      action: {
        type: 'ACTIVATE',
        atUtc: activateAt.toISOString(),
        actor: { actorId: 'human_scheduler', kind: 'HUMAN' },
      },
      capability,
    });
    assert.equal(result.ok, true);
    current = result.ok ? result.record : current;
    assert.equal(current.state, 'ACTIVE');

    const store = createCapabilityActivationStore({ [capabilityId]: current });
    const env = {
      SUNREY_LIVE_CAPABILITIES: capabilityId,
      SUNREY_LIVE_AUTHORIZED_BY: 'Nick',
    };
    assert.equal(isLiveCapabilityActive(capabilityId, env, { activationStore: store }), true);
    assert.ok(evidence);
    assert.ok(directory);
  });

  it('blocks AI actors, duplicate approvers, proposer self-approval, and veto inside time lock', () => {
    const capabilityId = 'helios.venue.kraken_spot';
    const capability = LIVE_CAPABILITY_REGISTRY.find((row) => row.id === capabilityId);
    assert.ok(capability);
    const binding = syntheticEvidenceBinding();
    const evidence = syntheticEvidence();
    let record = initialCapabilityActivationRecord(capabilityId);

    let result = transitionCapabilityActivation({
      record,
      action: { type: 'ASSEMBLE_EVIDENCE', evidenceDigests: evidence },
      capability,
      evidenceBinding: binding,
    });
    assert.equal(result.ok, true);
    record = result.ok ? result.record : record;

    result = transitionCapabilityActivation({
      record,
      action: {
        type: 'SUBMIT_FOR_REVIEW',
        proposerId: 'human_proposer',
        atUtc: '2026-01-01T00:00:00.000Z',
        actor: { actorId: 'agent_bot', kind: 'AI' },
      },
      capability,
    });
    assert.equal(result.ok, false);

    result = transitionCapabilityActivation({
      record,
      action: {
        type: 'SUBMIT_FOR_REVIEW',
        proposerId: 'human_proposer',
        atUtc: '2026-01-01T00:00:00.000Z',
        actor: { actorId: 'human_proposer', kind: 'HUMAN' },
      },
      capability,
    });
    assert.equal(result.ok, true);
    record = result.ok ? result.record : record;

    const approver = makeApprover({ approverId: 'human_counsel', role: 'COUNSEL' });
    const proposerApprover = makeApprover({ approverId: 'human_proposer', role: 'COMPLIANCE' });
    const directory = [approver, proposerApprover].map(({ privateKey: _omit, ...entry }) => entry);
    const approval = signApproval({
      capabilityId,
      evidence,
      approver,
      atUtc: '2026-01-01T01:00:00.000Z',
    });
    result = transitionCapabilityActivation({
      record,
      action: { type: 'RECORD_APPROVAL', approval, directory, verifyEd25519 },
      capability,
    });
    assert.equal(result.ok, true);
    record = result.ok ? result.record : record;

    const duplicate = signApproval({
      capabilityId,
      evidence,
      approver,
      atUtc: '2026-01-01T02:00:00.000Z',
    });
    result = transitionCapabilityActivation({
      record,
      action: { type: 'RECORD_APPROVAL', approval: duplicate, directory, verifyEd25519 },
      capability,
    });
    assert.equal(result.ok, true);
    record = result.ok ? result.record : record;
    assert.equal(record.state, 'UNDER_REVIEW');

    const proposerApproval = signApproval({
      capabilityId,
      evidence,
      approver: proposerApprover,
      atUtc: '2026-01-01T03:00:00.000Z',
    });
    result = transitionCapabilityActivation({
      record,
      action: { type: 'RECORD_APPROVAL', approval: proposerApproval, directory, verifyEd25519 },
      capability,
    });
    assert.equal(result.ok, true);
    record = result.ok ? result.record : record;
    assert.equal(record.state, 'UNDER_REVIEW');

    const { record: approved } = advanceToApproved(capabilityId, 'COMPANY_TREASURY');
    let scheduled = approved;
    result = transitionCapabilityActivation({
      record: scheduled,
      action: {
        type: 'SCHEDULE',
        atUtc: '2026-01-05T00:00:00.000Z',
        actor: { actorId: 'human_scheduler', kind: 'HUMAN' },
      },
      capability,
    });
    assert.equal(result.ok, true);
    scheduled = result.ok ? result.record : scheduled;

    result = transitionCapabilityActivation({
      record: scheduled,
      action: {
        type: 'VETO',
        approverId: 'human_counsel',
        atUtc: '2026-01-05T12:00:00.000Z',
        actor: { actorId: 'human_counsel', kind: 'HUMAN' },
      },
      capability,
    });
    assert.equal(result.ok, true);
    scheduled = result.ok ? result.record : scheduled;
    assert.equal(scheduled.state, 'UNDER_REVIEW');
  });

  it('SUSPEND works from every non-revoked state', () => {
    const capabilityId = 'helios.data.public';
    const capability = LIVE_CAPABILITY_REGISTRY.find((row) => row.id === capabilityId);
    assert.ok(capability);
    const states = [
      'LICENSE_REQUIRED',
      'EVIDENCE_ASSEMBLED',
      'UNDER_REVIEW',
      'APPROVED',
      'SCHEDULED',
      'ACTIVE',
    ] as const;
    for (const state of states) {
      const record = Object.freeze({
        ...initialCapabilityActivationRecord(capabilityId),
        state,
      });
      const result = transitionCapabilityActivation({
        record,
        action: {
          type: 'SUSPEND',
          atUtc: '2026-01-01T00:00:00.000Z',
          actor: { actorId: 'human_ops', kind: 'HUMAN' },
        },
        capability,
      });
      assert.equal(result.ok, true, state);
      if (result.ok) assert.equal(result.record.state, 'SUSPENDED');
    }
  });

  it('every SkyRey capability stays LICENSE_REQUIRED and cannot advance under production bindings', () => {
    for (const id of SKYREY_IDS) {
      const record = getCapabilityActivationRecord(id, productionCapabilityActivationStore);
      assert.equal(record.state, 'LICENSE_REQUIRED', id);
      const capability = LIVE_CAPABILITY_REGISTRY.find((row) => row.id === id);
      assert.ok(capability);
      assert.equal(capability.status, 'LICENSE_REQUIRED', id);
      const assemble = transitionCapabilityActivation({
        record,
        action: { type: 'ASSEMBLE_EVIDENCE', evidenceDigests: syntheticEvidence() },
        capability,
      });
      assert.equal(assemble.ok, false, id);
    }
    const env = {
      SUNREY_LIVE_CAPABILITIES: SKYREY_IDS.join(','),
      SUNREY_LIVE_AUTHORIZED_BY: 'Nick',
    };
    const resolution = resolveLiveCapabilities(env);
    assert.equal(resolution.active.size, 0);
  });
});