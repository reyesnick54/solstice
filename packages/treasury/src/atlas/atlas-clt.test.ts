import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../../../config/src/clock.ts';
import { CLT_TEST_TS } from './clt-test-helpers.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';
import {
  asInstitutionId,
  asPseudonymousAccountRef,
  asTenantId,
} from './ids.ts';
import { commitAccountState, commitPseudonymousAccountRef, randomCommitmentSalt } from './commitment.ts';
import { SimulationInstitutionalGateway } from './gateway.ts';
import { createCryptographicLedgerTwinService } from './service.ts';
import { assertTenantAccess, readCurrentVerifiedState } from './api.ts';
import { observationFromGatewayReport } from './gateway.ts';
import { runAtlasCltSimulator } from './simulator.ts';
import { computeMerkleRoot } from './merkle.ts';
import { CryptographicLedgerTwinStore } from './clt-store.ts';

describe('ATLAS Cryptographic Ledger Twin', () => {
  const institutionId = asInstitutionId('inst_test');
  const institutionIdStr = 'inst_test';
  const tenantA = asTenantId('tenant_a');
  const tenantAStr = 'tenant_a';
  const tenantB = asTenantId('tenant_b');
  const accountRef = asPseudonymousAccountRef('pseu_acct_001');
  const accountRefStr = 'pseu_acct_001';

  it('produces deterministic commitments for identical inputs', () => {
    const clock = new FrozenClock(CLT_TEST_TS.t10);
    const service = createCryptographicLedgerTwinService({ clock });
    const observation = observationFromGatewayReport(
      {
        institutionId: institutionIdStr,
        tenantId: tenantAStr,
        pseudonymousAccountRef: accountRefStr,
        currency: 'USD',
        reportedLedgerBalanceMinor: 100n,
        reportedAvailableBalanceMinor: 90n,
        sourceEventSequence: 1n,
        sourceTimestamp: CLT_TEST_TS.t09,
        attestationStatus: 'AUTHENTICATED',
        sequenceAssurance: 'RELIABLE_SEQUENCE',
        idempotencyKey: 'k1',
      },
      clock,
      'evidence_1',
    );
    const a = service.ingestObservation(observation);
    assert.equal(a.accepted, true);
    const state = service.store.getCurrentState(tenantA, accountRef);
    assert.ok(state);
    const c1 = commitAccountState(state);
    const c2 = commitAccountState({ ...state });
    assert.equal(c1, c2);
    const salt = randomCommitmentSalt();
    assert.equal(commitPseudonymousAccountRef('pseu_acct_001', salt), commitPseudonymousAccountRef('pseu_acct_001', salt));
  });

  it('rejects duplicate and out-of-order events without overwriting history', () => {
    const clock = new FrozenClock(CLT_TEST_TS.t10);
    const service = createCryptographicLedgerTwinService({ clock });
    const base = {
      institutionId: institutionIdStr,
      tenantId: tenantAStr,
      pseudonymousAccountRef: accountRefStr,
      currency: 'USD',
      reportedLedgerBalanceMinor: 100n,
      reportedAvailableBalanceMinor: 100n,
      sourceTimestamp: CLT_TEST_TS.t09,
      attestationStatus: 'AUTHENTICATED' as const,
      sequenceAssurance: 'RELIABLE_SEQUENCE' as const,
    };
    const first = service.ingestObservation(
      observationFromGatewayReport({ ...base, sourceEventSequence: 1n, idempotencyKey: 'a' }, clock),
    );
    assert.equal(first.accepted, true);
    const dup = service.ingestObservation(
      observationFromGatewayReport({ ...base, sourceEventSequence: 1n, idempotencyKey: 'a' }, clock),
    );
    assert.equal(dup.accepted, false);
    const outOfOrder = service.ingestObservation(
      observationFromGatewayReport({ ...base, sourceEventSequence: 1n, idempotencyKey: 'b' }, clock),
    );
    assert.equal(outOfOrder.accepted, false);
    const history = service.store.listStateHistory(tenantA, accountRef);
    assert.equal(history.length, 1);
  });

  it('does not silently replace verified state with conflicted observations', () => {
    const clock = new FrozenClock(CLT_TEST_TS.t10);
    const service = createCryptographicLedgerTwinService({ clock });
    const base = {
      institutionId: institutionIdStr,
      tenantId: tenantAStr,
      pseudonymousAccountRef: accountRefStr,
      currency: 'USD',
      reportedAvailableBalanceMinor: 100n,
      sourceTimestamp: CLT_TEST_TS.t09,
      attestationStatus: 'AUTHENTICATED' as const,
      sequenceAssurance: 'RELIABLE_SEQUENCE' as const,
    };
    service.ingestObservation(
      observationFromGatewayReport(
        { ...base, reportedLedgerBalanceMinor: 100n, sourceEventSequence: 1n, idempotencyKey: 'v1' },
        clock,
      ),
    );
    const verified = service.store.getCurrentState(tenantA, accountRef);
    assert.equal(verified?.classification, 'VERIFIED');
    service.ingestObservation(
      observationFromGatewayReport(
        {
          ...base,
          reportedLedgerBalanceMinor: 50n,
          reportedAvailableBalanceMinor: 50n,
          sourceEventSequence: 1n,
          idempotencyKey: 'v2',
        },
        clock,
      ),
    );
    const after = service.store.getCurrentState(tenantA, accountRef);
    assert.equal(after?.classification, 'VERIFIED');
    assert.equal(after?.reportedLedgerBalanceMinor, 100n);
  });

  it('classifies stale observations', () => {
    const clock = new FrozenClock(CLT_TEST_TS.t30);
    const service = createCryptographicLedgerTwinService({ clock });
    service.ingestObservation(
      observationFromGatewayReport(
        {
          institutionId: institutionIdStr,
          tenantId: tenantAStr,
          pseudonymousAccountRef: accountRefStr,
          currency: 'USD',
          reportedLedgerBalanceMinor: 1n,
          reportedAvailableBalanceMinor: 1n,
          sourceEventSequence: 1n,
          sourceTimestamp: CLT_TEST_TS.t27,
          attestationStatus: 'AUTHENTICATED',
          sequenceAssurance: 'RELIABLE_SEQUENCE',
          idempotencyKey: 'stale',
        },
        clock,
      ),
    );
    const state = service.store.getCurrentState(tenantA, accountRef);
    assert.equal(state?.classification, 'STALE');
  });

  it('enforces tenant isolation on read APIs', () => {
    const store = new CryptographicLedgerTwinStore();
    const clock = new FrozenClock(CLT_TEST_TS.t10);
    const service = createCryptographicLedgerTwinService({ clock, store });
    service.ingestObservation(
      observationFromGatewayReport(
        {
          institutionId: institutionIdStr,
          tenantId: tenantAStr,
          pseudonymousAccountRef: accountRefStr,
          currency: 'USD',
          reportedLedgerBalanceMinor: 1n,
          reportedAvailableBalanceMinor: 1n,
          sourceEventSequence: 1n,
          sourceTimestamp: CLT_TEST_TS.t09,
          attestationStatus: 'AUTHENTICATED',
          sequenceAssurance: 'RELIABLE_SEQUENCE',
          idempotencyKey: 't',
        },
        clock,
      ),
    );
    const ok = readCurrentVerifiedState(store, { authorizedTenantId: tenantA }, tenantA);
    assert.equal(ok.accounts.length, 1);
    assert.throws(() => assertTenantAccess({ authorizedTenantId: tenantA }, tenantB));
    assert.throws(() => readCurrentVerifiedState(store, { authorizedTenantId: tenantA }, tenantB));
  });

  it('hydrates store snapshot for restart survivability', () => {
    const clock = new FrozenClock(CLT_TEST_TS.t10);
    const service = createCryptographicLedgerTwinService({ clock });
    service.ingestObservation(
      observationFromGatewayReport(
        {
          institutionId: institutionIdStr,
          tenantId: tenantAStr,
          pseudonymousAccountRef: accountRefStr,
          currency: 'USD',
          reportedLedgerBalanceMinor: 5n,
          reportedAvailableBalanceMinor: 5n,
          sourceEventSequence: 1n,
          sourceTimestamp: CLT_TEST_TS.t09,
          attestationStatus: 'AUTHENTICATED',
          sequenceAssurance: 'RELIABLE_SEQUENCE',
          idempotencyKey: 'h',
        },
        clock,
      ),
    );
    const snap = service.store.snapshot();
    const reloaded = new CryptographicLedgerTwinStore();
    reloaded.hydrate(snap);
    assert.equal(reloaded.listCurrentStates(tenantA).length, 1);
    assert.equal(reloaded.listObservationsForTenant(tenantA).length, 1);
  });

  it('seals evidence without granting execution authority', () => {
    const clock = new FrozenClock(CLT_TEST_TS.t10);
    const vault = new EvidenceVault(clock);
    const service = createCryptographicLedgerTwinService({ clock, evidence: vault });
    service.ingestObservation(
      observationFromGatewayReport(
        {
          institutionId: institutionIdStr,
          tenantId: tenantAStr,
          pseudonymousAccountRef: accountRefStr,
          currency: 'USD',
          reportedLedgerBalanceMinor: 1n,
          reportedAvailableBalanceMinor: 1n,
          sourceEventSequence: 1n,
          sourceTimestamp: CLT_TEST_TS.t09,
          attestationStatus: 'AUTHENTICATED',
          sequenceAssurance: 'RELIABLE_SEQUENCE',
          idempotencyKey: 'ev',
        },
        clock,
      ),
    );
    assert.ok(vault.list().length >= 1);
    const payload = vault.list()[0]!.payload as Record<string, unknown>;
    assert.equal(payload.grantsExecutionAuthority, false);
    assert.equal(payload.grantsFinancialEffect, false);
  });

  it('runs synchronization simulator through provider failure', async () => {
    const report = await runAtlasCltSimulator();
    assert.equal(report.providerFailureRecovered, true);
    assert.equal(report.finalClassification, 'VERIFIED');
    assert.ok(report.accepted >= 2);
  });

  it('rejects unsupported currency', () => {
    const clock = new FrozenClock(CLT_TEST_TS.t10);
    const service = createCryptographicLedgerTwinService({ clock });
    const bad = observationFromGatewayReport(
      {
        institutionId: institutionIdStr,
        tenantId: tenantAStr,
        pseudonymousAccountRef: accountRefStr,
        currency: 'XXX',
        reportedLedgerBalanceMinor: 1n,
        reportedAvailableBalanceMinor: 1n,
        sourceEventSequence: 1n,
        sourceTimestamp: CLT_TEST_TS.t09,
        attestationStatus: 'AUTHENTICATED',
        sequenceAssurance: 'RELIABLE_SEQUENCE',
        idempotencyKey: 'cur',
      },
      clock,
    );
    const result = service.ingestObservation(bad);
    assert.equal(result.accepted, false);
  });

  it('computes merkle root deterministically', () => {
    const leaves = ['a'.repeat(64), 'b'.repeat(64)];
    assert.equal(computeMerkleRoot(leaves), computeMerkleRoot(leaves));
  });

  it('gateway sync ingests batch observations', async () => {
    const clock = new FrozenClock(CLT_TEST_TS.t10);
    const service = createCryptographicLedgerTwinService({ clock });
    const gateway = new SimulationInstitutionalGateway({ institutionId, tenantId: tenantA });
    gateway.enqueue({
      pseudonymousAccountRef: accountRef,
      currency: 'USD',
      reportedLedgerBalanceMinor: 9n,
      reportedAvailableBalanceMinor: 9n,
      sourceEventSequence: 1n,
      sourceTimestamp: CLT_TEST_TS.t09,
      attestationStatus: 'AUTHENTICATED',
      sequenceAssurance: 'RELIABLE_SEQUENCE',
      idempotencyKey: 'gw',
    });
    const result = await service.synchronizeFromGateway(gateway);
    assert.equal(result.accepted, 1);
  });
});