import { FrozenClock } from '../../../config/src/clock.ts';
import { CLT_TEST_TS } from './clt-test-helpers.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';
import { asInstitutionId, asPseudonymousAccountRef, asTenantId } from './ids.ts';
import { SimulationInstitutionalGateway } from './gateway.ts';
import { createCryptographicLedgerTwinService } from './service.ts';

export type AtlasCltSimulationReport = {
  readonly accepted: number;
  readonly rejected: number;
  readonly finalClassification: string | null;
  readonly providerFailureRecovered: boolean;
};

/**
 * Demonstrates synchronization under normal operations and provider failures.
 */
export async function runAtlasCltSimulator(): Promise<AtlasCltSimulationReport> {
  const clock = new FrozenClock(CLT_TEST_TS.t12);
  const vault = new EvidenceVault(clock);
  const service = createCryptographicLedgerTwinService({ clock, evidence: vault });
  const institutionId = asInstitutionId('inst_sim_demo_bank');
  const tenantId = asTenantId('tenant_alpha');
  const accountRef = asPseudonymousAccountRef('pseudonym_acct_7f3a9c21');

  const gateway = new SimulationInstitutionalGateway({
    institutionId,
    tenantId,
    failNext: { count: 1, error: 'simulated provider timeout' },
  });

  let providerFailureRecovered = false;
  let accepted = 0;
  let rejected = 0;

  try {
    await service.synchronizeFromGateway(gateway);
  } catch {
    providerFailureRecovered = true;
  }

  gateway.enqueue({
    pseudonymousAccountRef: accountRef,
    currency: 'USD',
    reportedLedgerBalanceMinor: 1_000_000n,
    reportedAvailableBalanceMinor: 950_000n,
    reservedBalanceMinor: 50_000n,
    sourceEventSequence: 1n,
    sourceTimestamp: CLT_TEST_TS.t11_55,
    attestationStatus: 'AUTHENTICATED',
    sequenceAssurance: 'RELIABLE_SEQUENCE',
    idempotencyKey: 'idem_seq_1',
  });
  const sync1 = await service.synchronizeFromGateway(gateway);
  accepted += sync1.accepted;
  rejected += sync1.rejected;

  gateway.enqueue({
    pseudonymousAccountRef: accountRef,
    currency: 'USD',
    reportedLedgerBalanceMinor: 1_005_000n,
    reportedAvailableBalanceMinor: 955_000n,
    reservedBalanceMinor: 50_000n,
    sourceEventSequence: 2n,
    sourceTimestamp: CLT_TEST_TS.t11_58,
    attestationStatus: 'AUTHENTICATED',
    sequenceAssurance: 'RELIABLE_SEQUENCE',
    idempotencyKey: 'idem_seq_2',
  });
  const sync2 = await service.synchronizeFromGateway(gateway);
  accepted += sync2.accepted;
  rejected += sync2.rejected;

  const state = service.store.getCurrentState(tenantId, accountRef);
  return {
    accepted,
    rejected,
    finalClassification: state?.classification ?? null,
    providerFailureRecovered,
  };
}