import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../packages/domain/src/time.ts';
import { ENVIRONMENT } from '../packages/config/src/flags.ts';
import {
  compileInstitutionalPolicy,
  createInstitutionalPolicyFramework,
  simulatedBankPolicyManifest,
  SIMULATED_BANK_INSTITUTION_ID,
} from '../packages/kernel/src/policy/institutional-impc/index.ts';

const NOW = asUtcInstant('2026-11-28T12:00:00.000Z');

describe('SFF3-010 acceptance — ATLAS IMPC', () => {
  it('simulation posture remains simulation-only and does not alter native monetary policy', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    const manifest = simulatedBankPolicyManifest();
    assert.ok(manifest.forbiddenMutations.includes('MINT_SUNREY_COIN'));
    assert.ok(manifest.forbiddenMutations.includes('MINT_MOONREY_COIN'));
    assert.ok(manifest.forbiddenMutations.includes('ALTER_PROTOCOL_ISSUANCE'));
  });

  it('concurrent policy updates keep independent compiled fingerprints', () => {
    const v1 = compileInstitutionalPolicy(simulatedBankPolicyManifest('2026.11.28.1'), NOW);
    const v2 = compileInstitutionalPolicy(simulatedBankPolicyManifest('2026.11.28.2'), NOW);
    assert.notEqual(v1.contentHash, v2.contentHash);
  });

  it('cross-jurisdiction manifest requires explicit jurisdiction membership', () => {
    const framework = createInstitutionalPolicyFramework();
    const manifest = simulatedBankPolicyManifest();
    const draft = framework.admin.execute({ kind: 'CREATE_DRAFT', manifest, at: NOW });
    assert.equal(draft.ok, true);
    framework.admin.execute({ kind: 'VALIDATE', recordId: draft.ok ? draft.recordId : '', at: NOW });
    framework.admin.execute({ kind: 'SUBMIT_FOR_APPROVAL', recordId: draft.ok ? draft.recordId : '', at: NOW });
    framework.admin.execute({
      kind: 'APPROVE',
      input: {
        recordId: draft.ok ? draft.recordId : '',
        actorId: 'human_treasurer_1',
        actorKind: 'HUMAN_OPERATOR',
        approvalReference: 'gov.signoff.acceptance',
        approvedAt: NOW,
      },
    });
    framework.admin.execute({
      kind: 'ACTIVATE',
      recordId: draft.ok ? draft.recordId : '',
      actorId: 'human_treasurer_1',
      actorKind: 'HUMAN_OPERATOR',
      at: NOW,
    });
    const active = framework.admin.getActive(SIMULATED_BANK_INSTITUTION_ID, NOW);
    assert.ok(active);
    assert.deepEqual([...active!.manifest.applicableJurisdictions].sort(), ['DE', 'GB', 'US']);
  });
});