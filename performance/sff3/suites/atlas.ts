import { asUtcInstant } from '../../../packages/domain/src/time.ts';
import { createAtlasHarness } from '../../../packages/sunrey-chain/src/atlas/harness.ts';
import { SIM_BANK_WEST_ID } from '../../../packages/sunrey-chain/src/atlas/simulator/fixtures.ts';
import {
  compileInstitutionalPolicy,
  evaluateInstitutionalPolicy,
} from '../../../packages/kernel/src/policy/institutional-impc/index.ts';
import { simulatedBankPolicyManifest } from '../../../packages/kernel/src/policy/institutional-impc/fixtures/simulated-bank.ts';
import { systemClock } from '../../../packages/config/src/clock.ts';
import {
  issueAtlasSettlementCertificate,
  verifyAtlasSettlementCertificate,
} from '../../../packages/treasury/src/atlas/release-candidate/settlement-certificate.ts';
import { reconcileInstitutionalLegs } from '../../../packages/sunrey-chain/src/atlas/release-candidate/reconciliation-mesh.ts';
import { captureEnvironment } from '../../lib/env-metadata.ts';
import type { SuiteResult } from '../../lib/report.ts';
import { summarizeLatencyMs, timeMs } from '../../lib/stats.ts';

const ITERATIONS = 40;

export async function runAtlasSuite(profile: 'ci' | 'full'): Promise<SuiteResult> {
  const started = Date.now();
  const samples = profile === 'ci' ? 15 : ITERATIONS;
  const harness = createAtlasHarness();
  const gateway = harness.gateway;
  const ref = { institutionId: SIM_BANK_WEST_ID, accountId: 'acct-west-usd', currency: 'USD' };

  const syncSamples: number[] = [];
  const balanceSamples: number[] = [];
  for (let i = 0; i < samples; i += 1) {
    const correlationId = `sff3-059-atlas-${i}`;
    syncSamples.push(
      await timeMs(async () => {
        await gateway.getAccountState(SIM_BANK_WEST_ID, ref, correlationId);
      }),
    );
    balanceSamples.push(
      await timeMs(async () => {
        await gateway.getAvailableBalance(SIM_BANK_WEST_ID, ref, correlationId);
      }),
    );
  }

  const now = asUtcInstant(systemClock.now());
  const manifest = simulatedBankPolicyManifest();
  const policyCompileSamples: number[] = [];
  const policyEvalSamples: number[] = [];
  for (let i = 0; i < samples; i += 1) {
    policyCompileSamples.push(
      await timeMs(() => {
        compileInstitutionalPolicy(manifest, now);
      }),
    );
    const compiled = compileInstitutionalPolicy(manifest, now);
    policyEvalSamples.push(
      await timeMs(() => {
        evaluateInstitutionalPolicy({
          compiled,
          facts: Object.freeze({
            actionType: 'INITIATE_PAYMENT',
            currency: 'USD',
            minorUnits: 500_000n,
            settlementRail: 'ACH_SIM',
            beneficiaryClass: 'APPROVED_INSTITUTIONAL',
            beneficiaryKnown: true,
            jurisdiction: 'US',
            accountClass: 'OPERATING',
            productId: 'prod_institutional_payments',
            institutionalStateAgeMs: 1_000,
            dailySpentMinorUnits: 0n,
          }),
          at: now,
        });
      }),
    );
  }

  const certSamples: number[] = [];
  for (let i = 0; i < samples; i += 1) {
    const issuedAt = now;
    certSamples.push(
      await timeMs(() => {
        const issueInput = {
          settlementId: `settle-${i}`,
          institutionId: SIM_BANK_WEST_ID,
          capsuleCommitmentId: `cap-${i}`,
          evidenceVaultRef: `ev:${i}`,
          issuedAt,
          correlationId: `corr-${i}`,
        };
        const cert = issueAtlasSettlementCertificate(issueInput);
        verifyAtlasSettlementCertificate(cert, issueInput);
      }),
    );
  }

  const reconSamples: number[] = [];
  for (let i = 0; i < Math.min(samples, 20); i += 1) {
    reconSamples.push(
      await timeMs(() => {
        reconcileInstitutionalLegs(
          `report-${i}`,
          `recon-${i}`,
          now,
          Object.freeze([
            Object.freeze({
              institutionId: SIM_BANK_WEST_ID,
              accountRef: ref,
              ledgerMinorUnits: 1000n,
              providerMinorUnits: 1000n,
              currency: 'USD',
            }),
          ]),
        );
      }),
    );
  }

  return {
    suite: 'atlas',
    status: 'BENCHMARKED',
    durationMs: Date.now() - started,
    cases: [
      { name: 'account_state_sync', latency: summarizeLatencyMs(syncSamples), status: 'BENCHMARKED' },
      { name: 'available_balance', latency: summarizeLatencyMs(balanceSamples), status: 'BENCHMARKED' },
      { name: 'policy_compile', latency: summarizeLatencyMs(policyCompileSamples), status: 'BENCHMARKED' },
      { name: 'policy_evaluate', latency: summarizeLatencyMs(policyEvalSamples), status: 'BENCHMARKED' },
      { name: 'settlement_certificate', latency: summarizeLatencyMs(certSamples), status: 'BENCHMARKED' },
      { name: 'reconciliation', latency: summarizeLatencyMs(reconSamples), status: 'BENCHMARKED' },
    ],
    environment: captureEnvironment({ benchmarkTool: 'sff3-059', benchmarkToolVersion: 'atlas-suite' }),
    notes: ['In-process simulated institutions only; not live bank RTT'],
  };
}