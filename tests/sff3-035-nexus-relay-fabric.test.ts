import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { evaluateDeclaredChunks } from '../tools/architectural-linter/src/constitution.ts';
import { evaluateCapability, loadManifest } from '../tools/architectural-linter/src/manifest.ts';
import {
  NEXUS_RELAY_FABRIC_CAPABILITY,
  buildNexusRelayFabricQualificationReport,
  createThreeRelaySandboxNetwork,
} from '../packages/sovereign-financial-fabric/src/nexus/relay-fabric/index.ts';
import { lintSff3Boundary } from '../tools/architectural-linter/src/sff3-guards.ts';

const REPO_ROOT = join(import.meta.dirname, '..');

describe('SFF3-035 — NEXUS decentralized relay fabric qualification', () => {
  it('declares chunk requirements and capability owner', () => {
    const manifest = loadManifest(REPO_ROOT);
    const capability = evaluateCapability(manifest, 'sunrey-nexus-relay-fabric');
    assert.equal(capability.status, 'IMPLEMENTED');
    assert.equal(
      capability.owner,
      'packages/sovereign-financial-fabric/src/nexus/relay-fabric',
    );

    const declared = evaluateDeclaredChunks(REPO_ROOT, manifest).find((row) => row.chunk === 'SFF3-035');
    assert.ok(declared);
    assert.equal(declared.mustStop, false);
    assert.deepEqual(declared.missing, []);
  });

  it('exposes three independent relay instances without competing packages', () => {
    const network = createThreeRelaySandboxNetwork();
    assert.equal(network.mesh.list().length, 3);
    const operators = new Set(network.mesh.list().map((node) => node.record.operatorIdentityRef));
    assert.equal(operators.size, 3);
    assert.equal(lintSff3Boundary(REPO_ROOT).length, 0);
  });

  it('builds qualification report artifacts', () => {
    const report = buildNexusRelayFabricQualificationReport(REPO_ROOT);
    assert.equal(report.chunk, 'SFF3-035');
    assert.equal(report.multiRelaySandbox, true);
    assert.equal(report.deliveryAckNotFinancial, true);
    assert.equal(report.adrPresent, true);
    assert.equal(report.deploymentGuidePresent, true);
    assert.equal(NEXUS_RELAY_FABRIC_CAPABILITY.requiresNoNativeRelayToken, true);
  });
});