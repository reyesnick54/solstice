import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ENVIRONMENT } from '../packages/config/src/flags.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { buildAgentPassportDisclosure, passportNeverExposesSecrets } from '../packages/sunrey-agent/src/institutional-firewall/passport.ts';
import { simulationAgentIdentity, simulationInstitutionalMandate, SIM_INSTITUTION_ID } from '../packages/sunrey-agent/src/institutional-firewall/fixtures/simulation.ts';
import { createNexusSeiIdentityPort } from '../packages/sovereign-financial-fabric/src/nexus/sei-bridge.ts';
import { asSff3CorrelationId } from '../packages/sovereign-financial-fabric/src/correlation/index.ts';
import { createCorrelationBundle } from '../packages/sff-shared-foundations/src/correlation/correlation.ts';
import {
  NEXUS_IDENTITY_AUDIT_INVENTORY,
  NEXUS_SEI_CAPABILITY,
  SIM_SEI_SIGNING_SECRET,
  agentPassportIsNotFinancialMandate,
  mergeAgentPassportIntoSeiDisclosure,
  simulationSeiFixtures,
} from '../packages/identity/src/nexus/index.ts';

const NOW = asUtcInstant('2026-11-29T06:00:00.000Z');

describe('SFF3-034 — NEXUS Sovereign Economic Identity Protocol', () => {
  it('remains simulation-only and never grants financial execution', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(NEXUS_SEI_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(NEXUS_SEI_CAPABILITY.mayAuthorizeFinancialExecution, false);
    for (const row of simulationSeiFixtures()) {
      assert.equal(row.sei.grantsExecutionAuthority, false);
      assert.equal(row.credential.grantsFinancialAuthority, false);
    }
  });

  it('maps audit inventory to canonical owners only', () => {
    assert.equal(NEXUS_IDENTITY_AUDIT_INVENTORY.humanIdentity.owner, 'packages/identity');
    assert.equal(NEXUS_IDENTITY_AUDIT_INVENTORY.aiAgentIdentity.owner.includes('sunrey-agent'), true);
    assert.equal(NEXUS_IDENTITY_AUDIT_INVENTORY.verifiableCredentials.owner.includes('verifiable-credentials'), true);
  });

  it('integrates ATLAS Agent Passport without financial mandate', () => {
    const passport = buildAgentPassportDisclosure({
      identity: simulationAgentIdentity(NOW),
      mandate: simulationInstitutionalMandate(),
      requestingInstitutionId: SIM_INSTITUTION_ID,
    });
    assert.ok(passport);
    assert.equal(passportNeverExposesSecrets(passport!), true);
    const view = {
      agentId: passport!.agentId,
      institutionId: passport!.institutionId,
      securityQualification: passport!.securityQualification,
      permittedCapabilities: passport!.permittedCapabilities,
      credentialExpiresAt: passport!.credentialExpiresAt,
      revoked: passport!.revoked,
      mandateExpiresAt: passport!.mandateExpiresAt,
      grantsExecutionAuthority: false as const,
      grantsFinancialSigning: false as const,
    };
    assert.equal(agentPassportIsNotFinancialMandate(view), true);
    const caps = mergeAgentPassportIntoSeiDisclosure({
      passport: view,
      permittedCommunicationCapabilities: ['ECONOMIC_SIGNAL'],
    });
    assert.ok(caps.some((c) => c.startsWith('AGENT_DISCLOSURE:')));
  });

  it('verifies portable credentials through sovereign-financial-fabric NEXUS port', async () => {
    const correlation = createCorrelationBundle({
      bundleId: 'bundle_sff3_034_sei',
      economicMessageId: 'emsg_sff3_034',
      userOrAgentIntentId: 'intent_sff3_034',
      financialAuthorizationId: null,
      reservationId: null,
      executionId: null,
      externalSettlementId: null,
      accountingEntryIds: [],
      evidenceIds: [],
      finalReceiptId: null,
      createdAt: NOW,
    });
    const port = createNexusSeiIdentityPort({
      correlationId: asSff3CorrelationId(correlation.bundleId),
      signingSecretUtf8: SIM_SEI_SIGNING_SECRET,
    });
    const [fixture] = simulationSeiFixtures();
    const verified = await port.verifyPortableCredential({
      credential: fixture!.credential,
      sei: fixture!.sei,
      now: NOW,
      relayId: 'relay_independent_sim',
    });
    assert.equal(verified.ok, true);
    if (verified.ok) {
      assert.equal(verified.financialAuthorizationGranted, false);
    }
  });
});