import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../../../config/src/clock.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';
import {
  AgentActionVerificationGateway,
  issueAgentCapabilityCredential,
  verifyTransactionBoundAuthorization,
} from './index.ts';
import { AgentFirewallRevocationRegistry } from './revocation.ts';
import {
  SIM_AGENT_ID,
  SIM_COMM_SECRET,
  SIM_COUNTERPARTY,
  SIM_INSTITUTION_ID,
  SIM_INST_SIGNING_SECRET,
  simulationAgentActionRequest,
  simulationAgentIdentity,
  simulationInstitutionalMandate,
} from './fixtures/simulation.ts';

const NOW = asUtcInstant('2026-11-28T12:00:00.000Z');

function gateway() {
  const clock = new FrozenClock(NOW);
  const evidence = new EvidenceVault(clock);
  const revocations = new AgentFirewallRevocationRegistry();
  const secrets = new Map([[SIM_AGENT_ID, SIM_COMM_SECRET]]);
  return new AgentActionVerificationGateway(clock, evidence, revocations, {}, SIM_INST_SIGNING_SECRET, secrets);
}

describe('ATLAS institutional agent financial firewall', () => {
  it('allows a bounded institutional agent action with transaction-bound terms', async () => {
    const gw = gateway();
    const request = simulationAgentActionRequest({ now: NOW, capability: true });
    const result = await gw.evaluate(request);
    assert.equal(result.decision, 'ALLOW_PROPOSAL');
    assert.ok(result.transactionBound);
    assert.ok(result.reservationId);
    const verify = verifyTransactionBoundAuthorization({
      terms: result.transactionBound!,
      institutionSigningSecretUtf8: SIM_INST_SIGNING_SECRET,
      now: NOW,
      expected: {
        recipientRef: SIM_COUNTERPARTY,
        amountMinor: 10_00n,
        currency: 'USD',
        assetRef: 'FIAT_ACH',
        purposeCode: 'VENDOR_PAYMENT',
      },
    });
    assert.equal(verify.ok, true);
  });
});