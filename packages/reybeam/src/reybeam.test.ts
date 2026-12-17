import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  REYBEAM_CAPABILITY_ID,
  REYBEAM_OBSERVABILITY_WAVE,
  REYBEAM_TRANSPORT_WAVE,
  REYBEAM_WAVE,
  reybeamPackageIdentity,
  reybeamWave1Posture,
  reybeamWave3Posture,
  reybeamWave4Posture,
  reybeamWave5Posture,
  REYBEAM_FULL_STACK_WAVE,
} from './index.ts';

describe('@solstice/reybeam Wave 5', () => {
  it('exports Wave 5 posture constants and pure helpers', () => {
    assert.equal(REYBEAM_WAVE, 5);
    assert.equal(REYBEAM_OBSERVABILITY_WAVE, 5);
    assert.equal(REYBEAM_TRANSPORT_WAVE, 3);
    assert.equal(REYBEAM_CAPABILITY_ID, 'reybeam');
    const durable = reybeamWave1Posture();
    assert.equal(durable.wave, 1);
    assert.equal(durable.domainOnly, true);
    assert.equal(durable.durableEvidenceEnabled, true);
    assert.equal(durable.durableCoreEnabled, true);
    assert.equal(durable.transportEnabled, false);
    assert.equal(durable.financialMutationEnabled, false);
    assert.equal(durable.liveConnectivity, false);
    const transport = reybeamWave3Posture();
    assert.equal(transport.wave, 3);
    assert.equal(transport.transportEnabled, true);
    assert.equal(transport.financialMutationEnabled, false);
    assert.equal(transport.liveConnectivity, false);
    const messaging = reybeamWave4Posture();
    assert.equal(messaging.wave, 4);
    assert.equal(messaging.messagingFlowEnabled, true);
    assert.equal(messaging.financialMutationEnabled, false);
    const wave5 = reybeamWave5Posture();
    assert.equal(wave5.wave, REYBEAM_FULL_STACK_WAVE);
    assert.equal(wave5.fullStackConformanceEnabled, true);
    assert.equal(wave5.observabilityEnabled, true);
    assert.equal(wave5.commandApiEnabled, true);
    assert.equal(wave5.experienceReadEnabled, true);
    assert.equal(wave5.opsRunbooksEnabled, true);
    assert.equal(wave5.gatewayEnforcementEnabled, true);
    assert.equal(wave5.infrastructureKillSwitchesEnabled, true);
    assert.equal(wave5.auditorEvidenceExportEnabled, true);
    assert.equal(wave5.financialMutationEnabled, false);
    const identity = reybeamPackageIdentity();
    assert.equal(identity.npmName, '@solstice/reybeam');
    assert.equal(identity.capabilityId, REYBEAM_CAPABILITY_ID);
  });
});