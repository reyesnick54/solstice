import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { findLiveCapability } from '@solstice/config';

import {
  activateTestimonyCustodianSet,
  anchorTestimonyCommitment,
  aggregateTestimonyReleases,
  createInMemoryTestimonyPorts,
  exportTestimonyPartnerBundle,
  intakeSealedTestimony,
  markTestimonySimulationFixtureCaller,
  placeTestimonyHold,
  registerTestimonyPartner,
  releaseTestimonyAggregate,
  requestTestimonyDecryption,
  rotateTestimonyShares,
  runTestimonyCeremony,
  runTestimonyRetention,
  TESTIMONY_DEPLOYMENT_ENVIRONMENTS,
  withdrawTestimonyPartner,
  type TestimonyDeploymentEnvironment,
  type TestimonyVaultContext,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';
import { PRODUCTION_RANDOM_BYTES_PORT } from '../src/testimony/random-port.ts';

const REPO = join(import.meta.dirname, '..', '..', '..');

function walkRoutes(dir: string, out: string[] = []): string[] {
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
    return out;
  }
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (entry === 'node_modules') {
      continue;
    }
    if (statSync(full).isDirectory()) {
      walkRoutes(full, out);
    } else if (entry.endsWith('.ts') && full.includes('routes')) {
      out.push(full);
    }
  }
  return out;
}

function validInputs(at: string) {
  return {
    partner: {
      partnerId: 'partner:hr-doc:sim-1',
      agreementDigest: 'cd'.repeat(32),
      registeredAtUtc: at,
    },
    custodian: {
      custodianSetId: 'custodian-set:sim-1',
      version: 1,
      custodianOrgIds: ['c1', 'c2', 'c3', 'c4', 'c5'],
      jurisdictionCodes: ['US-CA', 'DE-BE', 'GB-ENG'],
      activatedAtUtc: at,
    },
    commitment: {
      commitmentDigest: 'ef'.repeat(32),
      partnerId: 'partner:hr-doc:sim-1',
      custodianSetId: 'custodian-set:sim-1',
      custodianSetVersion: 1,
      monthBucket: '2026-01' as const,
    },
  };
}

function ctxForEnv(
  env: TestimonyDeploymentEnvironment,
  ports: ReturnType<typeof createInMemoryTestimonyPorts>,
): TestimonyVaultContext {
  return Object.freeze({
    deploymentEnvironment: env,
    caller: markTestimonySimulationFixtureCaller(),
    ports,
    liveCapabilityEnv: {
      SUNREY_LIVE_CAPABILITIES: 'skyrey-testimony-vault',
      SUNREY_LIVE_AUTHORIZED_BY: 'test',
    },
    testimonyVaultEnabledFlag: true,
    randomBytesPort: PRODUCTION_RANDOM_BYTES_PORT,
  });
}

describe('P10.10 testimony disabled paths', () => {
  const at = '2026-06-01T00:00:00.000Z';
  const inputs = validInputs(at);

  for (const env of TESTIMONY_DEPLOYMENT_ENVIRONMENTS) {
    if (env === 'SIMULATION') {
      continue;
    }
    it(`returns CAPABILITY_DISABLED in ${env} for every entry point`, async () => {
      const ports = createInMemoryTestimonyPorts();
      const ctx = ctxForEnv(env, ports);
      const calls = [
        () => registerTestimonyPartner(ctx, inputs.partner),
        () =>
          intakeSealedTestimony(ctx, {
            testimonyId: 'tst_disabled',
            partnerId: inputs.partner.partnerId,
            custodianSetId: inputs.custodian.custodianSetId,
            custodianSetVersion: 1,
            intakeAtUtc: at,
            monthBucket: '2026-06',
            plaintext: testimonyPlaintext(Uint8Array.from([1, 2])),
            commitmentKey: Uint8Array.from({ length: 32 }, () => 3),
            contentSalt: Uint8Array.from({ length: 32 }, () => 4),
          }),
        () => anchorTestimonyCommitment(ctx, { commitment: inputs.commitment, anchoredAtUtc: at }),
        () => activateTestimonyCustodianSet(ctx, inputs.custodian),
        () => runTestimonyCeremony(ctx, { ceremonyId: 'cer-1', atUtc: at, custodianSetId: inputs.custodian.custodianSetId }),
        () => rotateTestimonyShares(ctx, { custodianSetId: inputs.custodian.custodianSetId, atUtc: at }),
        () => requestTestimonyDecryption(ctx, { requestId: 'r1', commitmentDigest: inputs.commitment.commitmentDigest, atUtc: at }),
        () => aggregateTestimonyReleases(ctx, { aggregateId: 'a1', monthBucket: '2026-06', kThreshold: 5, atUtc: at }),
        () => releaseTestimonyAggregate(ctx, { aggregateId: 'a1', gateDecisionDigest: 'aa'.repeat(32), atUtc: at }),
        () => withdrawTestimonyPartner(ctx, { partnerId: inputs.partner.partnerId, atUtc: at }),
        () => placeTestimonyHold(ctx, { holdId: 'h1', commitmentDigest: inputs.commitment.commitmentDigest, atUtc: at }),
        () => runTestimonyRetention(ctx, { runId: 'ret-1', atUtc: at }),
        () => exportTestimonyPartnerBundle(ctx, { partnerId: inputs.partner.partnerId, exportId: 'ex-1', atUtc: at }),
      ];
      for (const call of calls) {
        const result = await call();
        assert.equal(result.ok, false);
        if (!result.ok) {
          assert.equal(result.error.code, 'CAPABILITY_DISABLED');
        }
      }
      assert.equal(ports.spy.partnerWrites, 0);
      assert.equal(ports.spy.intakeWrites, 0);
      assert.equal(ports.spy.anchorWrites, 0);
      assert.equal(ports.spy.custodianWrites, 0);
      assert.equal(ports.spy.auditWrites, 0);
      assert.equal(ports.spy.keyGenCalls, 0);
    });
  }

  it('TESTIMONY_VAULT_ENABLED test flag alone still blocks without live licence', async () => {
    const ports = createInMemoryTestimonyPorts();
    const ctx = ctxForEnv('SANDBOX', ports);
    const cap = findLiveCapability('skyrey-testimony-vault');
    assert.ok(cap);
    assert.equal(cap.status, 'LICENSE_REQUIRED');
    const result = await registerTestimonyPartner(ctx, inputs.partner);
    assert.equal(result.ok, false);
    assert.equal(result.ok ? undefined : result.error.code, 'CAPABILITY_DISABLED');
  });

  it('no HTTP route tables mention testimony', () => {
    const roots = [
      join(REPO, 'services/api/src'),
      join(REPO, 'packages/sunrey-explorer/src'),
    ];
    const haystacks: string[] = [];
    for (const root of roots) {
      haystacks.push(...walkRoutes(root));
    }
    const civicRoutes = join(REPO, 'services/api/src/civic-integrity-routes.ts');
    haystacks.push(civicRoutes, join(REPO, 'services/api/src/routes.ts'));
    for (const file of haystacks) {
      if (!statSync(file, { throwIfNoEntry: false })) {
        continue;
      }
      const text = readFileSync(file, 'utf8').toLowerCase();
      assert.equal(text.includes('testimony'), false, file);
    }
  });
});