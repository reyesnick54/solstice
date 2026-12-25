import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  activateTestimonyCustodianSet,
  createInMemoryTestimonyPorts,
  intakeSealedTestimony,
  listTestimonyAuditTrail,
  markTestimonyDeterministicRandomPort,
  markTestimonySimulationFixtureCaller,
  registerTestimonyPartner,
  verifyTestimonyAuditChain,
  type TestimonyVaultContext,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

function simulationCtx(ports: ReturnType<typeof createInMemoryTestimonyPorts>): TestimonyVaultContext {
  let n = 1;
  return Object.freeze({
    deploymentEnvironment: 'SIMULATION',
    caller: markTestimonySimulationFixtureCaller(),
    ports,
    liveCapabilityEnv: {},
    randomBytesPort: markTestimonyDeterministicRandomPort({
      randomBytes: (len) => Uint8Array.from({ length: len }, () => (n++ & 0xff)),
    }),
  });
}

describe('P10.9 testimony audit trail', () => {
  it('seals append-only audit events for simulation pipeline steps', async () => {
    const ports = createInMemoryTestimonyPorts();
    const ctx = simulationCtx(ports);
    const at = '2026-01-15T12:00:00.000Z';

    const partner = await registerTestimonyPartner(ctx, {
      partnerId: 'partner:hr-doc:sim-1',
      agreementDigest: 'ab'.repeat(32),
      registeredAtUtc: at,
    });
    assert.equal(partner.ok, true);

    await activateTestimonyCustodianSet(ctx, {
      custodianSetId: 'custodian-set:sim-1',
      version: 1,
      custodianOrgIds: ['c1', 'c2', 'c3', 'c4', 'c5'],
      jurisdictionCodes: ['US-CA', 'DE-BE', 'GB-ENG'],
      activatedAtUtc: at,
    });

    const intake = await intakeSealedTestimony(ctx, {
      testimonyId: 'tst_audit_trail_001',
      partnerId: 'partner:hr-doc:sim-1',
      custodianSetId: 'custodian-set:sim-1',
      custodianSetVersion: 1,
      intakeAtUtc: at,
      monthBucket: '2026-01',
      plaintext: testimonyPlaintext(Buffer.from('synthetic fixture narrative', 'utf8')),
      commitmentKey: secureRandomBytes(32),
      contentSalt: secureRandomBytes(32),
    });
    assert.equal(intake.ok, true);

    const trail = await listTestimonyAuditTrail(ctx);
    assert.equal(trail.ok, true);
  assert.ok(trail.value.length >= 3);
    const chain = verifyTestimonyAuditChain(trail.value);
    assert.equal(chain.ok, true);
  });
});