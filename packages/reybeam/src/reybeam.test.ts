import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  REYBEAM_CAPABILITY_ID,
  REYBEAM_WAVE,
  reybeamPackageIdentity,
  reybeamWave0Posture,
  reybeamWave1Posture,
} from './index.ts';

describe('@solstice/reybeam Wave 1', () => {
  it('exports Wave 1 posture constants and pure helpers', () => {
    assert.equal(REYBEAM_WAVE, 1);
    assert.equal(REYBEAM_CAPABILITY_ID, 'reybeam');
    const wave0 = reybeamWave0Posture();
    assert.equal(wave0.wave, 0);
    const posture = reybeamWave1Posture();
    assert.equal(posture.wave, 1);
    assert.equal(posture.domainOnly, true);
    assert.equal(posture.durableCoreEnabled, true);
    assert.equal(posture.transportEnabled, false);
    assert.equal(posture.financialMutationEnabled, false);
    assert.equal(posture.liveConnectivity, false);
    const identity = reybeamPackageIdentity();
    assert.equal(identity.npmName, '@solstice/reybeam');
    assert.equal(identity.capabilityId, REYBEAM_CAPABILITY_ID);
  });
});