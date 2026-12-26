import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { findLiveCapability, liveCapabilityBlocker } from '@solstice/config';
import {
  REQUIRED_SKYREY_ACTIVATION_APPROVAL_ROLES,
  SKYREY_ACTIVATION_CAPABILITY_IDS,
  SKYREY_ACTIVATION_LIVE_CONNECTIVITY_FORBIDDEN,
  assertSkyreyActivationNeverFlipsLiveFlags,
  buildSkyreyActivationMachineSnapshot,
  deriveSkyreyActivationState,
  recordSkyreyActivationApproval,
  skyreyActivationPrerequisiteBundleDigest,
  type SkyreyActivationPrerequisites,
} from '@solstice/civic-integrity/assurance';

const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const DIGEST_C = 'c'.repeat(64);
const NOW = '2026-01-01T00:00:00.000Z';

function fixturePrerequisites(capabilityId: string, licenseReference: string | null = null): SkyreyActivationPrerequisites {
  const row = findLiveCapability(capabilityId);
  assert.ok(row);
  return Object.freeze({
    capabilityId,
    counselPackManifestDigest: DIGEST_A,
    threatRegisterDigest: DIGEST_B,
    goNoGoReportDigest: DIGEST_C,
    licenseReference,
    adrRefs: Object.freeze([row.adr]),
  });
}

function humanApprovals(prerequisites: SkyreyActivationPrerequisites, startActor = 1) {
  const rows = [];
  for (let i = 0; i < REQUIRED_SKYREY_ACTIVATION_APPROVAL_ROLES.length; i += 1) {
    const role = REQUIRED_SKYREY_ACTIVATION_APPROVAL_ROLES[i];
    assert.ok(role);
    rows.push(
      recordSkyreyActivationApproval({
        prerequisites,
        role,
        actorId: `human_${startActor + i}`,
        actorKind: 'HUMAN',
        recordedAtUtc: NOW,
      }),
    );
  }
  return rows;
}

describe('P11.7 — SkyRey activation state machine', () => {
  it('keeps live connectivity forbidden at compile time', () => {
    assert.equal(SKYREY_ACTIVATION_LIVE_CONNECTIVITY_FORBIDDEN, true);
    assert.doesNotThrow(() => assertSkyreyActivationNeverFlipsLiveFlags());
  });

  it('covers every SkyRey live capability id from the registry', () => {
    for (const id of SKYREY_ACTIVATION_CAPABILITY_IDS) {
      assert.ok(findLiveCapability(id), id);
    }
    assert.equal(SKYREY_ACTIVATION_CAPABILITY_IDS.length, 6);
  });

  it('derives prerequisite bundle digests deterministically', () => {
    const cap = SKYREY_ACTIVATION_CAPABILITY_IDS[0];
    assert.ok(cap);
    const prereq = fixturePrerequisites(cap);
    const d1 = skyreyActivationPrerequisiteBundleDigest(prereq);
    const d2 = skyreyActivationPrerequisiteBundleDigest(prereq);
    assert.equal(d1, d2);
    assert.match(d1, /^[0-9a-f]{64}$/);
  });

  it('rejects non-human activation approvals', () => {
    const cap = SKYREY_ACTIVATION_CAPABILITY_IDS[0];
    assert.ok(cap);
    const prereq = fixturePrerequisites(cap);
    const ai = recordSkyreyActivationApproval({
      prerequisites: prereq,
      role: 'PROTOCOL_AUTHORITY',
      actorId: 'model_1',
      actorKind: 'AI',
      recordedAtUtc: NOW,
    });
    assert.equal(ai.accepted, false);
    assert.equal(ai.rejectionReason, 'AI_CANNOT_APPROVE');
  });

  it('advances through OFF → PREREQUISITES → AWAITING → APPROVALS_SATISFIED → ACTIVATION_CANDIDATE', () => {
    const cap = 'skyrey-civic-source-connectors';
    const prereq = fixturePrerequisites(cap, 'fixture-licence-ref-001');
    assert.equal(liveCapabilityBlocker(findLiveCapability(cap)!), 'LICENSE_REQUIRED');

    assert.equal(
      deriveSkyreyActivationState({ prerequisites: null, approvals: [], goNoGoPassing: false }),
      'OFF',
    );
    assert.equal(
      deriveSkyreyActivationState({ prerequisites: prereq, approvals: [], goNoGoPassing: false }),
      'PREREQUISITES_RECORDED',
    );

    const partial = humanApprovals(prereq).slice(0, 2);
    assert.equal(
      deriveSkyreyActivationState({ prerequisites: prereq, approvals: partial, goNoGoPassing: true }),
      'AWAITING_HUMAN_APPROVALS',
    );

    const full = humanApprovals(prereq);
    assert.equal(
      deriveSkyreyActivationState({ prerequisites: prereq, approvals: full, goNoGoPassing: false }),
      'APPROVALS_SATISFIED',
    );
    assert.equal(
      deriveSkyreyActivationState({ prerequisites: prereq, approvals: full, goNoGoPassing: true }),
      'ACTIVATION_CANDIDATE',
    );
  });

  it('cannot reach ACTIVATION_CANDIDATE for LICENSE_REQUIRED capabilities without a licence reference', () => {
    const cap = 'skyrey-testimony-vault';
    const prereq = fixturePrerequisites(cap, null);
    const full = humanApprovals(prereq, 100);
    assert.equal(
      deriveSkyreyActivationState({ prerequisites: prereq, approvals: full, goNoGoPassing: true }),
      'APPROVALS_SATISFIED',
    );
  });

  it('builds a deterministic machine snapshot across capabilities', () => {
    const cap = SKYREY_ACTIVATION_CAPABILITY_IDS[0];
    assert.ok(cap);
    const prereq = fixturePrerequisites(cap, 'lic_fixture');
    const snap1 = buildSkyreyActivationMachineSnapshot({
      prerequisitesByCapability: { [cap]: prereq },
      approvals: humanApprovals(prereq),
      goNoGoPassingByCapability: { [cap]: true },
    });
    const snap2 = buildSkyreyActivationMachineSnapshot({
      prerequisitesByCapability: { [cap]: prereq },
      approvals: humanApprovals(prereq),
      goNoGoPassingByCapability: { [cap]: true },
    });
    assert.equal(snap1.machineDigest, snap2.machineDigest);
    const row = snap1.capabilities.find((c) => c.capabilityId === cap);
    assert.ok(row);
    assert.equal(row.state, 'ACTIVATION_CANDIDATE');
  });
});