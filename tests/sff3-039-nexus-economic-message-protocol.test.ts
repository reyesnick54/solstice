import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  EMP_CAPABILITY_ID,
  runEmpSimulationScenarios,
  NexusEmpSdk,
  FIXTURE_TEXT_MESSAGE,
} from '../packages/sovereign-financial-fabric/src/nexus/economic-message-protocol/index.ts';

describe('SFF3-039 NEXUS Economic Message Protocol acceptance', () => {
  it('documents EMP without competing nexus packages', () => {
    assert.equal(existsSync('docs/nexus/sff3-039-nexus-economic-message-protocol.md'), true);
    assert.equal(existsSync('docs/architecture/chunks/sff3-039-nexus-economic-message-protocol.json'), true);
    assert.equal(existsSync('packages/nexus'), false);
    assert.equal(
      existsSync('packages/sovereign-financial-fabric/src/nexus/economic-message-protocol/index.ts'),
      true,
    );
  });

  it('exposes SDK validation for fixtures', () => {
    const result = NexusEmpSdk.validateMessage(
      FIXTURE_TEXT_MESSAGE,
      {
        nowUtc: '2026-11-28T12:00:00.000Z',
        senderAuthenticated: true,
        recipientScopeValid: true,
        consumedNonces: new Set(),
        communicationPermissionGranted: true,
      },
      {
        payloadSchema: 'sunrey.sff3.emp.text-message.v1',
        bodyUtf8: 'Hello via NEXUS EMP',
        attachmentRefs: [],
      },
    );
    assert.equal(result.ok, true);
    assert.equal(EMP_CAPABILITY_ID, 'sunrey-nexus-economic-message-protocol');
  });

  it('passes simulation scenarios A–L', () => {
    const failed = runEmpSimulationScenarios().filter((row) => !row.passed);
    assert.deepEqual(failed, []);
  });
});