import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { createEvidenceVaultReadPort, EvidenceVault } from '../packages/evidence/src/index.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
  asReyBeamEvidenceVaultReadPort,
  buildReyBeamTransferEvidenceIndex,
  exportTransferEvidenceForAuditor,
  ReyBeamDurableEventRecorder,
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  resolveEvidenceIdsByCustomer,
  resolveEvidenceIdsByJurisdiction,
  resolveEvidenceIdsByPolicyVersion,
  resolveEvidenceIdsByTransaction,
} from '../packages/reybeam/src/index.ts';
import type { ReyBeamDurableEvidencePort } from '../packages/reybeam/src/durable/evidence-port.ts';

const NOW = asUtcInstant('2026-12-17T14:00:00.000Z');
const CUSTOMER_ID = 'cust_audit_1';
const JURISDICTION = 'GB';
const POLICY_VERSION = 'sim-policy-v3';
const TRANSACTION_ID = 'reybeam:settle:obj_audit_1';
const OBJECT_ID = asReyBeamObjectId('obj_audit_1');
const OBJECT_KEY = asReyBeamObjectKey('key_audit_1');
const DIGEST = asReyBeamEnvelopeDigest('e'.repeat(64));

function evidencePortForVault(vault: EvidenceVault): ReyBeamDurableEvidencePort {
  return Object.freeze({
    seal(input) {
      const record = vault.seal(input.kind, {
        object_id: input.object_id,
        object_key: input.object_key,
        envelope_digest: input.envelope_digest,
        observed_at: input.observed_at,
        ...input.payload,
      });
      return Object.freeze({ evidenceId: record.evidenceId, kind: input.kind });
    },
  });
}

function sealSettledTransferFixture(vault: EvidenceVault): {
  kernelEvidenceId: string;
  postedEvidenceId: string;
} {
  const recorder = new ReyBeamDurableEventRecorder(evidencePortForVault(vault));
  recorder.recordObjectAccepted({
    object_id: OBJECT_ID,
    object_key: OBJECT_KEY,
    envelope_digest: DIGEST,
    conversation_id: 'conv_audit',
    observed_at: NOW,
  });

  const kernel = vault.seal('KERNEL_DECISION', {
    intentId: TRANSACTION_ID,
    actionType: REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
    idempotencyKey: `reybeam:settle:${OBJECT_KEY}:${DIGEST}`,
    status: 'ALLOW',
    customerId: CUSTOMER_ID,
    decidedAt: NOW,
    executionAuthorityId: 'ea_audit_1',
    policy: {
      packId: 'sim-pack',
      packVersion: '3',
      versionId: POLICY_VERSION,
      jurisdiction: JURISDICTION,
      decision: 'ALLOW',
      reasonCodes: Object.freeze([]),
    },
    proofs: Object.freeze([]),
  });

  const posted = vault.seal('INTERNAL_TRANSFER_POSTED', {
    intentId: TRANSACTION_ID,
    customerId: CUSTOMER_ID,
    jurisdiction: JURISDICTION,
    policyVersion: POLICY_VERSION,
    journalId: 'journal_audit_1',
    executionAuthorityId: 'ea_audit_1',
    kernelEvidenceId: kernel.evidenceId,
    posted: true,
    growthAttributionRecorded: false,
  });

  return Object.freeze({
    kernelEvidenceId: kernel.evidenceId,
    postedEvidenceId: posted.evidenceId,
  });
}

function sealRefusedTransferFixture(vault: EvidenceVault): { kernelEvidenceId: string } {
  const kernel = vault.seal('KERNEL_DECISION', {
    intentId: TRANSACTION_ID,
    actionType: REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
    idempotencyKey: `reybeam:settle:${OBJECT_KEY}:${DIGEST}`,
    status: 'HOLD',
    customerId: CUSTOMER_ID,
    decidedAt: NOW,
    executionAuthorityId: null,
    policy: {
      versionId: POLICY_VERSION,
      jurisdiction: JURISDICTION,
      decision: 'HOLD',
      reasonCodes: Object.freeze(['MANUAL_REVIEW']),
    },
    proofs: Object.freeze([]),
  });

  vault.seal('INTERNAL_TRANSFER_KERNEL_REFUSED', {
    intentId: TRANSACTION_ID,
    customerId: CUSTOMER_ID,
    jurisdiction: JURISDICTION,
    policyVersion: POLICY_VERSION,
    status: 'HOLD',
    kernelEvidenceId: kernel.evidenceId,
    posted: false,
  });

  return Object.freeze({ kernelEvidenceId: kernel.evidenceId });
}

describe('ReyBeam auditor evidence export', () => {
  it('reconstructs a full transfer PCFE chain end to end', () => {
    const vault = new EvidenceVault(new FrozenClock(NOW));
    const sealed = sealSettledTransferFixture(vault);
    const readPort = asReyBeamEvidenceVaultReadPort(createEvidenceVaultReadPort(vault));

    const exportPackage = exportTransferEvidenceForAuditor({
      vault: readPort,
      anchor: Object.freeze({
        transactionId: TRANSACTION_ID,
        customerId: CUSTOMER_ID,
        jurisdiction: JURISDICTION,
        policyVersion: POLICY_VERSION,
        objectKey: OBJECT_KEY,
        objectId: OBJECT_ID,
      }),
    });

    assert.equal(exportPackage.chainVerified, true);
    assert.equal(exportPackage.settlementPosted, true);
    assert.ok(exportPackage.pcfeChain.length >= 3);
    assert.equal(
      exportPackage.pcfeChain.some((row) => row.evidenceId === sealed.kernelEvidenceId),
      true,
    );
    assert.equal(
      exportPackage.pcfeChain.some((row) => row.evidenceId === sealed.postedEvidenceId),
      true,
    );
    const kernelEvent = exportPackage.pcfeChain.find((row) => row.kind === 'KERNEL_DECISION');
    assert.ok(kernelEvent);
    assert.match(kernelEvent.permissionNarrative, /Compliance Kernel ALLOW/);
    assert.equal(kernelEvent.policyVersion, POLICY_VERSION);
    assert.equal(kernelEvent.jurisdiction, JURISDICTION);
  });

  it('does not mutate any evidence record during export', () => {
    const vault = new EvidenceVault(new FrozenClock(NOW));
    sealSettledTransferFixture(vault);
    const digestBefore = vault.list().map((row) => row.recordSha256).join('|');
    const countBefore = vault.count();
    const readPort = asReyBeamEvidenceVaultReadPort(createEvidenceVaultReadPort(vault));

    exportTransferEvidenceForAuditor({
      vault: readPort,
      anchor: Object.freeze({
        transactionId: TRANSACTION_ID,
        customerId: CUSTOMER_ID,
        jurisdiction: JURISDICTION,
        policyVersion: POLICY_VERSION,
      }),
    });
    exportTransferEvidenceForAuditor({
      vault: readPort,
      anchor: Object.freeze({
        transactionId: TRANSACTION_ID,
        customerId: CUSTOMER_ID,
        jurisdiction: JURISDICTION,
        policyVersion: POLICY_VERSION,
      }),
    });

    assert.equal(vault.count(), countBefore);
    assert.equal(vault.list().map((row) => row.recordSha256).join('|'), digestBefore);
    vault.verifyChain();
  });

  it('resolves indices by customer, transaction, jurisdiction, and policy version', () => {
    const vault = new EvidenceVault(new FrozenClock(NOW));
    const sealed = sealSettledTransferFixture(vault);
    const index = buildReyBeamTransferEvidenceIndex(vault.list());

    const byTx = resolveEvidenceIdsByTransaction(index, TRANSACTION_ID);
    assert.ok(byTx.includes(sealed.kernelEvidenceId));
    assert.ok(byTx.includes(sealed.postedEvidenceId));

    const byCustomer = resolveEvidenceIdsByCustomer(index, CUSTOMER_ID);
    assert.ok(byCustomer.includes(sealed.postedEvidenceId));

    const byJurisdiction = resolveEvidenceIdsByJurisdiction(index, JURISDICTION);
    assert.ok(byJurisdiction.includes(sealed.kernelEvidenceId));

    const byPolicy = resolveEvidenceIdsByPolicyVersion(index, POLICY_VERSION);
    assert.ok(byPolicy.includes(sealed.kernelEvidenceId));
  });

  it('exports no-settlement evidence for a Kernel refusal', () => {
    const vault = new EvidenceVault(new FrozenClock(NOW));
    const sealed = sealRefusedTransferFixture(vault);
    const readPort = asReyBeamEvidenceVaultReadPort(createEvidenceVaultReadPort(vault));

    const exportPackage = exportTransferEvidenceForAuditor({
      vault: readPort,
      anchor: Object.freeze({
        transactionId: TRANSACTION_ID,
        customerId: CUSTOMER_ID,
        jurisdiction: JURISDICTION,
        policyVersion: POLICY_VERSION,
      }),
    });

    assert.equal(exportPackage.settlementPosted, false);
    assert.ok(exportPackage.pcfeChain.length >= 2);
    assert.equal(
      exportPackage.pcfeChain.some((row) => row.evidenceId === sealed.kernelEvidenceId),
      true,
    );
    const refused = exportPackage.pcfeChain.find((row) => row.kind.endsWith('_KERNEL_REFUSED'));
    assert.ok(refused);
    assert.equal(refused.kernelStatus, 'HOLD');
    assert.match(refused.permissionNarrative, /posted=false/);
  });
});