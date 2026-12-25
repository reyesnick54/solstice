import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';

import { EvidenceVault } from '@solstice/evidence';
import { systemClock } from '@solstice/config';

import { secureRandomBytes } from '@solstice/security';

import {
  activateTestimonyCustodianSet,
  assertNoTestimonyProhibitedFields,
  auditCustodianDecryptRequest,
  buildPartnerAuditExport,
  createInMemoryTestimonyPorts,
  intakeSealedTestimony,
  listTestimonyAuditTrail,
  markTestimonyDeterministicRandomPort,
  markTestimonySimulationFixtureCaller,
  registerTestimonyPartner,
  signPartnerAuditExport,
  TestimonyTransparencyLog,
  testimonyHeadHmacVerifier,
  testimonyLogMerkleRoot,
  verifyPartnerAuditExportOffline,
  verifyTestimonyAuditChain,
  verifyTestimonyLogConsistencyProof,
  verifyTestimonyLogCosignedHead,
  verifyTestimonyLogInclusionProof,
  type TestimonyLogEntry,
  testimonyLogHeadSigningPayload,
  type TestimonyLogCosignedHead,
  type TestimonyVaultContext,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

function hmacSign(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

function sampleEntry(i: number): TestimonyLogEntry {
  return Object.freeze({
    kind: 'INTAKE_DECISION',
    entryId: `entry-${i}`,
    recordedAtUtc: `2026-01-${String((i % 28) + 1).padStart(2, '0')}T00:00:00.000Z`,
    partnerId: i % 3 === 0 ? 'partner-b' : 'partner-a',
    commitmentDigest: `${i.toString(16).padStart(64, '0')}`,
    decisionCode: i % 2 === 0 ? 'ACCEPT' : 'REJECT',
    monthBucket: '2026-01',
    adminRegionIso3166_2: 'ISO3166-2:US',
  });
}

function cosignedHead(
  log: TestimonyTransparencyLog,
  secrets: Record<string, string>,
): TestimonyLogCosignedHead {
  const head = Object.freeze({
    treeSize: log.treeSize,
    rootHash: log.rootHash(),
    timestampUtc: '2026-06-01T00:00:00.000Z',
  });
  const payload = testimonyLogHeadSigningPayload(head);
  return Object.freeze({
    head,
    operatorKeyId: 'operator-1',
    operatorSignatureHex: hmacSign(secrets['operator-1']!, payload),
    custodianCosignatures: Object.freeze([
      { custodianId: 'c1', keyId: 'cust-1', signatureHex: hmacSign(secrets['cust-1']!, payload) },
      { custodianId: 'c2', keyId: 'cust-2', signatureHex: hmacSign(secrets['cust-2']!, payload) },
      { custodianId: 'c3', keyId: 'cust-3', signatureHex: hmacSign(secrets['cust-3']!, payload) },
    ]),
  });
}

describe('wave10 testimony audit trail', () => {
  const secrets = {
    'operator-1': 'op-secret',
    'cust-1': 'c1-secret',
    'cust-2': 'c2-secret',
    'cust-3': 'c3-secret',
    'cust-4': 'c4-secret',
  };
  const verifier = testimonyHeadHmacVerifier(secrets);

  it('inclusion and consistency proofs verify for tree sizes 1..64 and fail when any hash changes', () => {
    const leaves: string[] = [];
    for (let n = 1; n <= 64; n += 1) {
      const log = new TestimonyTransparencyLog();
      for (let i = 0; i < n; i += 1) {
        log.append(sampleEntry(i));
      }
      const leafHashes = [...log.leafHashes()];
      for (let idx = 0; idx < n; idx += 1) {
        const proof = log.inclusionProof(idx);
        assert.ok(proof);
        assert.ok(
          verifyTestimonyLogInclusionProof({
            leafIndex: proof.leafIndex,
            treeSize: proof.treeSize,
            leafHash: proof.leafHash,
            rootHash: proof.rootHash,
            inclusionPath: proof.inclusionPath,
          }),
        );
        if (proof.inclusionPath.length > 0) {
          const tampered = [...proof.inclusionPath];
          tampered[0] = '0'.repeat(64);
          assert.equal(
            verifyTestimonyLogInclusionProof({
              leafIndex: proof.leafIndex,
              treeSize: proof.treeSize,
              leafHash: proof.leafHash,
              rootHash: proof.rootHash,
              inclusionPath: tampered,
            }),
            false,
          );
        }
        assert.equal(
          verifyTestimonyLogInclusionProof({
            leafIndex: proof.leafIndex,
            treeSize: proof.treeSize,
            leafHash: proof.leafHash,
            rootHash: 'f'.repeat(64),
            inclusionPath: proof.inclusionPath,
          }),
          false,
        );
      }
      if (n > 1) {
        for (let oldSize = 1; oldSize < n; oldSize += 1) {
          const path = log.consistencyProof(oldSize);
          assert.ok(
            verifyTestimonyLogConsistencyProof({
              firstSize: oldSize,
              secondSize: n,
              firstRoot: testimonyLogMerkleRoot(leafHashes.slice(0, oldSize)),
              secondRoot: log.rootHash(),
              consistencyPath: path,
            }),
          );
          if (path.length > 0) {
            const bad = [...path];
            bad[0] = '0'.repeat(64);
            assert.equal(
              verifyTestimonyLogConsistencyProof({
                firstSize: oldSize,
                secondSize: n,
                firstRoot: testimonyLogMerkleRoot(leafHashes.slice(0, oldSize)),
                secondRoot: log.rootHash(),
                consistencyPath: bad,
              }),
              false,
            );
          }
        }
      }
      leaves.push(log.rootHash());
    }
  });

  it('rejects a head with only two custodian cosignatures', () => {
    const log = new TestimonyTransparencyLog();
    log.append(sampleEntry(1));
    const head = cosignedHead(log, secrets);
    const invalid = Object.freeze({
      ...head,
      custodianCosignatures: head.custodianCosignatures.slice(0, 2),
    });
    assert.equal(verifyTestimonyLogCosignedHead(invalid, verifier), false);
  });

  it('custodian refuses a request missing from the log and halts on split view', () => {
    const log = new TestimonyTransparencyLog();
    const request = Object.freeze({
      kind: 'DECRYPTION_REQUEST' as const,
      entryId: 'req-1',
      recordedAtUtc: '2026-05-01T00:00:00.000Z',
      requestDigest: 'f'.repeat(64),
      decisionCode: 'PENDING',
    });
    log.append(sampleEntry(0));
    const proof = log.inclusionProof(0);
    assert.ok(proof);
    const signed = cosignedHead(log, secrets);
    const refusal = auditCustodianDecryptRequest({
      requestEntry: request,
      inclusionProof: proof,
      cosignedHead: signed,
      lastSeenHead: null,
      consistencyPath: [],
      headsBySize: new Map([[signed.head.treeSize, signed.head.rootHash]]),
      verifier,
    });
    assert.equal(refusal.outcome, 'REFUSE');

    log.append(request);
    const reqProof = log.inclusionProof(1);
    assert.ok(reqProof);
    const signed2 = cosignedHead(log, secrets);
    const split = auditCustodianDecryptRequest({
      requestEntry: request,
      inclusionProof: reqProof,
      cosignedHead: signed2,
      lastSeenHead: null,
      consistencyPath: [],
      headsBySize: new Map([
        [signed2.head.treeSize, signed2.head.rootHash],
        [signed2.head.treeSize, `${signed2.head.rootHash.slice(0, -1)}a`],
      ]),
      verifier,
    });
    assert.equal(split.outcome, 'HALT_SPLIT_VIEW');
  });

  it('refuses decrypt audit when the log grew since lastSeenHead but no consistency proof is supplied', () => {
    const log = new TestimonyTransparencyLog();
    const request = Object.freeze({
      kind: 'DECRYPTION_REQUEST' as const,
      entryId: 'req-grow',
      recordedAtUtc: '2026-05-02T00:00:00.000Z',
      requestDigest: 'a'.repeat(64),
      decisionCode: 'PENDING',
    });
    log.append(sampleEntry(0));
    const firstHead = cosignedHead(log, secrets).head;
    log.append(request);
    const reqProof = log.inclusionProof(1);
    assert.ok(reqProof);
    const signed = cosignedHead(log, secrets);
    const missingConsistency = auditCustodianDecryptRequest({
      requestEntry: request,
      inclusionProof: reqProof,
      cosignedHead: signed,
      lastSeenHead: firstHead,
      consistencyPath: [],
      headsBySize: new Map([[signed.head.treeSize, signed.head.rootHash]]),
      verifier,
    });
    assert.equal(missingConsistency.outcome, 'REFUSE');
    if (missingConsistency.outcome === 'REFUSE') {
      assert.equal(missingConsistency.reason, 'consistency proof required when log grows');
    }
  });

  it('deleting or reordering a past entry breaks consistency with the anchored head', () => {
    const log = new TestimonyTransparencyLog();
    for (let i = 0; i < 8; i += 1) {
      log.append(sampleEntry(i));
    }
    const anchored = cosignedHead(log, secrets);
    const leafHashes = [...log.leafHashes()];
    const tamperedOrder = [...leafHashes.slice(0, 4), leafHashes[5]!, leafHashes[4]!, ...leafHashes.slice(6)];
    assert.notEqual(testimonyLogMerkleRoot(tamperedOrder), anchored.head.rootHash);
    const shortened = leafHashes.slice(0, 7);
    assert.notEqual(testimonyLogMerkleRoot(shortened), anchored.head.rootHash);
    const path = log.consistencyProof(4);
    assert.equal(
      verifyTestimonyLogConsistencyProof({
        firstSize: 4,
        secondSize: 7,
        firstRoot: testimonyLogMerkleRoot(shortened.slice(0, 4)),
        secondRoot: testimonyLogMerkleRoot(shortened),
        consistencyPath: path,
      }),
      false,
    );
  });

  it('partner export verifies offline and contains nothing about other partners', () => {
    const log = new TestimonyTransparencyLog();
    log.append({ ...sampleEntry(1), partnerId: 'partner-a', entryId: 'a-1' });
    log.append({ ...sampleEntry(2), partnerId: 'partner-a', entryId: 'a-2' });
    log.append({ ...sampleEntry(3), partnerId: 'partner-b', entryId: 'b-1' });
    const signed = cosignedHead(log, secrets);
    const items = log
      .entries()
      .map((entry, leafIndex) => ({
        entry,
        proof: log.inclusionProof(leafIndex)!,
      }));
    const docBase = buildPartnerAuditExport({
      partnerId: 'partner-a',
      exportedAtUtc: '2026-07-01T00:00:00.000Z',
      cosignedHead: signed,
      entries: items,
    });
    assert.equal(docBase.items.length, 2);
    assert.ok(docBase.items.every((item) => item.entry.partnerId === 'partner-a'));
    const doc = signPartnerAuditExport(docBase, 'operator-1', (payload) =>
      hmacSign(secrets['operator-1']!, payload),
    );
    assert.equal(verifyPartnerAuditExportOffline(doc, verifier), true);
  });

  it('rejects partner export when entry content does not match inclusion leaf hash', () => {
    const log = new TestimonyTransparencyLog();
    log.append({ ...sampleEntry(1), partnerId: 'partner-a', entryId: 'a-1' });
    const signed = cosignedHead(log, secrets);
    const proof = log.inclusionProof(0)!;
    const docBase = buildPartnerAuditExport({
      partnerId: 'partner-a',
      exportedAtUtc: '2026-07-01T00:00:00.000Z',
      cosignedHead: signed,
      entries: [{ entry: { ...sampleEntry(99), partnerId: 'partner-a', entryId: 'a-1' }, proof }],
    });
    const doc = signPartnerAuditExport(docBase, 'operator-1', (payload) =>
      hmacSign(secrets['operator-1']!, payload),
    );
    assert.equal(verifyPartnerAuditExportOffline(doc, verifier), false);
  });

  it('rejects log entries that carry prohibited fields', () => {
    assert.throws(() =>
      assertNoTestimonyProhibitedFields({
        kind: 'INTAKE_DECISION',
        email: 'x@y.z',
      }),
    );
    const vault = new EvidenceVault(systemClock);
    const log = new TestimonyTransparencyLog(vault);
    assert.throws(() =>
      log.append({
        kind: 'INTAKE_DECISION',
        entryId: 'bad',
        recordedAtUtc: '2026-01-01T00:00:00.000Z',
        partnerId: 'partner-a',
        // @ts-expect-error intentional prohibited field for test
        freeText: 'secret',
      }),
    );
  });
});

describe('P10.10 simulation operations audit trail', () => {
  it('seals append-only audit events for simulation pipeline steps', async () => {
    const ports = createInMemoryTestimonyPorts();
    let n = 1;
    const ctx: TestimonyVaultContext = Object.freeze({
      deploymentEnvironment: 'SIMULATION',
      caller: markTestimonySimulationFixtureCaller(),
      ports,
      liveCapabilityEnv: {},
      randomBytesPort: markTestimonyDeterministicRandomPort({
        randomBytes: (len) => Uint8Array.from({ length: len }, () => (n++ & 0xff)),
      }),
    });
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