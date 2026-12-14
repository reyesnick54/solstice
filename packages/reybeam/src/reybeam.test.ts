import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
  REYBEAM_CAPABILITY_ID,
  REYBEAM_WAVE,
  reybeamPackageIdentity,
  reybeamWave0Posture,
} from './index.ts';

const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = join(PACKAGE_ROOT, '../..');

describe('@solstice/reybeam Wave 0', () => {
  it('exports Wave 0 posture constants and pure helpers', () => {
    assert.equal(REYBEAM_WAVE, 0);
    assert.equal(REYBEAM_CAPABILITY_ID, 'sunrey-reybeam');
    const posture = reybeamWave0Posture();
    assert.equal(posture.wave, 0);
    assert.equal(posture.domainOnly, true);
    assert.equal(posture.transportEnabled, false);
    assert.equal(posture.financialMutationEnabled, false);
    assert.equal(posture.liveConnectivity, false);
    const identity = reybeamPackageIdentity();
    assert.equal(identity.npmName, '@solstice/reybeam');
    assert.equal(identity.capabilityId, REYBEAM_CAPABILITY_ID);
  });

  it('typechecks with the package tsconfig', () => {
    const result = spawnSync(
      process.execPath,
      [
        join(REPO_ROOT, 'node_modules/typescript/bin/tsc'),
        '--noEmit',
        '-p',
        join(PACKAGE_ROOT, 'tsconfig.json'),
      ],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    );
    if (result.status !== 0) {
      assert.fail([result.stdout, result.stderr].filter(Boolean).join('\n'));
    }
  });
});