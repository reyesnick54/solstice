import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ATLAS_LIVE_CONNECTIVITY_ENABLED,
  ATLAS_PRODUCTION_ACTIVE,
} from '../types.ts';
import { createAtlasHarness } from '../harness.ts';
import { SIM_BANK_NORTH_ID, SIM_BANK_SOUTH_ID, SIM_BANK_WEST_ID } from '../simulator/fixtures.ts';
import { evaluateAgentFirewall } from './agent-firewall.ts';
import { verifyAtlasSettlementCertificate, issueAtlasSettlementCertificate } from '../../../../treasury/src/atlas/release-candidate/settlement-certificate.ts';
import { AtlasWebhookHub } from './webhooks.ts';
import { sandboxTokenForInstitution, parseInstitutionSandboxAuthorization } from './institution-auth.ts';
import { runAtlasE2eTreasuryDemonstration } from '../../../../treasury/src/atlas/release-candidate/e2e-scenario.ts';
import { buildAtlasReleaseCandidateReadinessReport } from './readiness-report.ts';
import { createAtlasReleaseCandidateRuntime } from '../../../../treasury/src/atlas/release-candidate/orchestrator.ts';

describe('SFF3-018 ATLAS institutional release candidate', () => {
  it('seeds three independent simulated institutions', () => {
    const { gateway } = createAtlasHarness();
    const ids = gateway.registry().list().map((row) => row.institutionId).sort();
    assert.deepEqual(ids, [SIM_BANK_NORTH_ID, SIM_BANK_SOUTH_ID, SIM_BANK_WEST_ID].sort());
    assert.equal(ATLAS_LIVE_CONNECTIVITY_ENABLED, false);
    assert.equal(ATLAS_PRODUCTION_ACTIVE, false);
  });

  it('rejects agent instructions outside mandate bounds', () => {
    const runtime = createAtlasReleaseCandidateRuntime();
    const decision = evaluateAgentFirewall(runtime.harness.simulators.treasuryAgents, {
      agentId: 'agent:helios-west-treasury',
      institutionId: SIM_BANK_WEST_ID,
      mandateRef: 'mandate:west-treasury-v1',
      amountMinorUnits: 9_000_000n,
      economicActionType: 'AGENT_INITIATED_PAYMENT',
    });
    assert.equal(decision.allowed, false);
    assert.equal(decision.reasonCode, 'MANDATE_TRANSACTION_LIMIT');
  });

  it('issues and verifies settlement certificates', () => {
    const input = {
      settlementId: 'stl:test-1',
      institutionId: SIM_BANK_WEST_ID,
      capsuleCommitmentId: 'cap:test',
      evidenceVaultRef: 'ev:test',
      issuedAt: '2026-11-28T12:00:00.000Z',
      correlationId: 'corr-cert-1',
    };
    const certificate = issueAtlasSettlementCertificate(input);
    assert.equal(verifyAtlasSettlementCertificate(certificate, input), true);
  });

  it('delivers authenticated webhooks with replay protection', () => {
    const hub = new AtlasWebhookHub();
    hub.register({
      subscriptionId: 'sub:test',
      institutionId: SIM_BANK_WEST_ID,
      endpointUrl: 'https://simulation.invalid/hooks',
      eventTypes: Object.freeze(['SETTLEMENT_FINALIZED']),
      signingSecretRef: 'simulation/ref',
      active: true,
    });
    const first = hub.emit({
      institutionId: SIM_BANK_WEST_ID,
      eventType: 'SETTLEMENT_FINALIZED',
      payloadDigest: 'digest-1',
      issuedAt: '2026-11-28T12:00:00.000Z',
      replayNonce: 'nonce-1',
    });
    assert.equal(first.length, 1);
    assert.equal(hub.verifyDelivery(first[0]!), true);
    const replay = hub.emit({
      institutionId: SIM_BANK_WEST_ID,
      eventType: 'SETTLEMENT_FINALIZED',
      payloadDigest: 'digest-1',
      issuedAt: '2026-11-28T12:00:00.000Z',
      replayNonce: 'nonce-1',
    });
    assert.equal(replay.length, 0);
  });

  it('parses institution sandbox authorization tokens', () => {
    const token = sandboxTokenForInstitution(SIM_BANK_WEST_ID);
    const parsed = parseInstitutionSandboxAuthorization(
      `Bearer ${token}`,
      SIM_BANK_WEST_ID,
      (id) => sandboxTokenForInstitution(id),
    );
    assert.ok(parsed);
    assert.equal(parsed!.institutionId, SIM_BANK_WEST_ID);
  });

  it('runs treasury cross-currency end-to-end demonstration', async () => {
    const report = await runAtlasE2eTreasuryDemonstration();
    assert.equal(report.ok, true);
    assert.ok(report.settlementId);
    assert.ok(report.certificateDigest);
    assert.equal(report.persistenceRoundTrip, true);
    assert.ok(report.metricsSnapshot.settlementCount >= 1);
  });

  it('produces a truthful readiness report', () => {
    const runtime = createAtlasReleaseCandidateRuntime();
    const readiness = buildAtlasReleaseCandidateReadinessReport(runtime.metrics.snapshot());
    assert.equal(readiness.readyForLiveRegulatedBanking, false);
    assert.ok(readiness.unresolvedDependencies.length > 0);
  });

  it('recovers after simulated provider outage', async () => {
    const runtime = createAtlasReleaseCandidateRuntime();
    runtime.harness.simulators.south.state.flags.providerOutage = true;
    const outage = await runtime.harness.gateway.getAvailableBalance(
      SIM_BANK_SOUTH_ID,
      { institutionId: SIM_BANK_SOUTH_ID, accountId: 'acct-south-001', currency: 'USD' },
      'corr-outage',
    );
    assert.equal(outage.ok, false);
    runtime.harness.simulators.south.state.flags.providerOutage = false;
    const recovered = await runtime.harness.gateway.getAvailableBalance(
      SIM_BANK_SOUTH_ID,
      { institutionId: SIM_BANK_SOUTH_ID, accountId: 'acct-south-001', currency: 'USD' },
      'corr-recovered',
    );
    assert.equal(recovered.ok, true);
  });
});