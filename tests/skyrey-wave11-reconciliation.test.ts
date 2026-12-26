/**
 * Wave 11 reconciliation — regression tests for the findings fixed when the parallel Wave 11 merges
 * were consolidated (docs/assurance/skyrey-findings.json SKY-F-001, -004, -005, -010, -011, -013).
 */

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { buildCapabilityStateProof } from '../packages/civic-integrity/src/assurance/capability-state-proof.ts';
import { TESTIMONY_VAULT_ENABLED } from '../packages/civic-integrity/src/testimony/flags.ts';
import { productionCapabilityActivationStore, isCapabilityActivationStateActive } from '../packages/config/src/index.ts';

const ROOT = join(import.meta.dirname, '..');
const require = createRequire(import.meta.url);

describe('Wave 11 reconciliation', () => {
  it('one owner per Wave 11 concern', () => {
    const removed = [
      // second formal registry and its models (P11.3 lives in the chain formal registry)
      'packages/civic-integrity/formal',
      'packages/civic-integrity/src/assurance/models',
      'packages/civic-integrity/src/assurance/explore.ts',
      // second and third threat models / registers (P11.1)
      'docs/architecture/threat-models/SKYREY_CIP_CORE_THREAT_MODEL.md',
      'docs/architecture/threat-models/SKYREY_CIP_SYSTEM_THREAT_MODEL.md',
      'docs/assurance/skyrey-threat-register.v1.json',
      'packages/civic-integrity/src/assurance/threat-registry.ts',
      'packages/civic-integrity/src/assurance/threat-coverage.ts',
      'scripts/check-skyrey-threats.mjs',
      // duplicate go/no-go (P11.6), activation state machine (P11.7), counsel generator (P11.8)
      'packages/civic-integrity/src/assurance/trust-metrics-go-no-go.ts',
      'docs/assurance/skyrey-go-no-go-report.v1.json',
      'packages/civic-integrity/src/assurance/activation-state-machine.ts',
      'packages/civic-integrity/src/assurance/counsel-packs.ts',
      // duplicate performance planner (P11.4), DR drill (P11.5), tracker (P11.9)
      'packages/civic-integrity/src/assurance/perf-qualify.ts',
      'packages/civic-integrity/src/assurance/disaster-recovery-drill.ts',
      'docs/assurance/skyrey-remediation-tracker.json',
      // duplicate ADRs
      'docs/architecture/adr/ADR-0058-skyrey-wave10-testimony-vault.md',
      'docs/architecture/adr/ADR-0052-open-protocol-native-asset-set.md',
    ];
    for (const rel of removed) assert.equal(existsSync(join(ROOT, rel)), false, `${rel} came back`);
    // One Shamir implementation: the versioned-share API delegates to ./shamir/shamir.ts.
    const shamir = readFileSync(join(ROOT, 'packages/security/src/shamir-gf256.ts'), 'utf8');
    assert.match(shamir, /from '\.\/shamir\/shamir\.ts'/);
    assert.doesNotMatch(shamir, /function lagrangeAtZero|function evalPolynomial/);
  });

  it('the threat coverage test never copies the repository', () => {
    const text = readFileSync(join(ROOT, 'tests/skyrey-threat-coverage.test.ts'), 'utf8');
    assert.doesNotMatch(text, /cpSync|mkdtempSync|copyFileSync/);
  });

  it('check:api refuses a spec that is not valid YAML', () => {
    const { checkApiSpecs } = require('../scripts/check-api-specs.mjs') as {
      checkApiSpecs: (root: string) => { findings: string[] };
    };
    const dir = mkdtempSync(join(tmpdir(), 'skyrey-yaml-'));
    try {
      mkdirSync(join(dir, 'api'), { recursive: true });
      writeFileSync(
        join(dir, 'api', 'broken.openapi.yaml'),
        'openapi: 3.1.0\ninfo:\n  title: broken\n  version: v1\npaths:\n  /v1/x:\n    get:\n      operationId: x\n      responses:\n        "200":\n          description: data: not quoted\n',
      );
      const { findings } = checkApiSpecs(dir);
      assert.ok(findings.some((f) => f.includes('broken.openapi.yaml')), findings.join('\n'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('the capability state proof reads the testimony vault switch from the code', () => {
    const proof = buildCapabilityStateProof();
    assert.equal(proof.testimonyVaultEnabled, TESTIMONY_VAULT_ENABLED);
    assert.equal(buildCapabilityStateProof({ testimonyVaultEnabled: true }).testimonyVaultEnabled, true);
  });

  it('live capability test hooks are only used by tests', () => {
    const { findCapabilityActivationHookViolations } = require('../scripts/check-capability-activation-test-hooks.mjs') as {
      findCapabilityActivationHookViolations: (root: string) => string[];
    };
    assert.deepEqual(findCapabilityActivationHookViolations(ROOT), []);
    // A production file that builds an ACTIVE store to pass as an adapter's liveGate is caught.
    const fixture = mkdtempSync(join(tmpdir(), 'activation-hooks-'));
    try {
      mkdirSync(join(fixture, 'packages/platform/src'), { recursive: true });
      writeFileSync(
        join(fixture, 'packages/platform/src/runner.ts'),
        "const gate = { activationStore: createActivationStoreWithActiveCapabilities(['treasury.payouts.nium']) };\n",
      );
      writeFileSync(join(fixture, 'packages/platform/src/runner.test.ts'), 'createActivationStoreWithActiveCapabilities([]);\n');
      const hits = findCapabilityActivationHookViolations(fixture);
      assert.equal(hits.length, 1);
      assert.match(hits[0] ?? '', /packages\/platform\/src\/runner\.ts:1/);
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
    // Writing ACTIVE straight into the production store activates nothing: the record must carry
    // evidence the production binding accepts and verified approvals.
    const id = 'helios.venue.kraken_spot';
    productionCapabilityActivationStore.set(
      Object.freeze({
        capabilityId: id,
        state: 'ACTIVE',
        evidenceDigests: null,
        proposerId: null,
        approvals: Object.freeze([]),
        scheduledAtUtc: null,
        vetoApproverId: null,
        transitionCount: 0,
      }),
    );
    try {
      assert.equal(isCapabilityActivationStateActive(id), false);
    } finally {
      productionCapabilityActivationStore.set(
        Object.freeze({
          capabilityId: id,
          state: 'LICENSE_REQUIRED',
          evidenceDigests: null,
          proposerId: null,
          approvals: Object.freeze([]),
          scheduledAtUtc: null,
          vetoApproverId: null,
          transitionCount: 0,
        }),
      );
    }
  });

  it('qualification evidence digests do not depend on command output', () => {
    const text = readFileSync(join(ROOT, 'scripts/skyrey-qualify.mjs'), 'utf8');
    assert.match(text, /stepEvidenceDigest\(stepId/);
    assert.doesNotMatch(text, /digestStdout|run\.stdout\}\\n\$\{run\.stderr/);
  });
});
