import { asUtcInstant } from '../../../domain/src/time.ts';
import type { SolsticeIdentityId } from '../ids.ts';
import { issuePortableCommunicationCredential } from './credential.ts';
import { buildSovereignEconomicIdentity } from './profile.ts';
import type { SeiActorClassification, SeiAssuranceClassification } from './types.ts';

export const SIM_SEI_SIGNING_SECRET = 'sim-nexus-sei-issuer-secret-v1' as const;
export const SIM_SEI_ISSUER_DID = 'did:web:simulation.sunrey.example:sei' as const;
export const SIM_NOW = asUtcInstant('2026-11-29T06:00:00.000Z');

const FIXTURE_ACTORS: ReadonlyArray<{
  readonly fixtureId: string;
  readonly identityId: string;
  readonly subject: SolsticeIdentityId | string;
  readonly classification: SeiActorClassification;
  readonly assurance: SeiAssuranceClassification;
  readonly commId: string;
}> = [
  {
    fixtureId: 'human_alice',
    identityId: 'sei_human_alice',
    subject: 'iden_sim_human_alice' as SolsticeIdentityId,
    classification: 'INDIVIDUAL_HUMAN',
    assurance: 'VERIFIED_INDIVIDUAL',
    commId: 'comm_human_alice_v1',
  },
  {
    fixtureId: 'bank_northwind',
    identityId: 'sei_inst_northwind',
    subject: 'iden_sim_bank_northwind',
    classification: 'FINANCIAL_INSTITUTION',
    assurance: 'VERIFIED_INSTITUTION',
    commId: 'comm_bank_northwind_v1',
  },
  {
    fixtureId: 'enterprise_orion',
    identityId: 'sei_ent_orion',
    subject: 'iden_sim_enterprise_orion',
    classification: 'ENTERPRISE',
    assurance: 'VERIFIED_ENTERPRISE',
    commId: 'comm_enterprise_orion_v1',
  },
  {
    fixtureId: 'agent_treasury',
    identityId: 'sei_agent_treasury',
    subject: 'agent_treasury_assist_1',
    classification: 'AI_AGENT',
    assurance: 'QUALIFIED_AI_AGENT',
    commId: 'comm_agent_treasury_v1',
  },
  {
    fixtureId: 'machine_cell_3',
    identityId: 'sei_machine_cell_3',
    subject: 'productive:machine.cell-3',
    classification: 'AUTONOMOUS_MACHINE',
    assurance: 'QUALIFIED_MACHINE_OR_PRODUCTIVE_ASSET',
    commId: 'comm_machine_cell_3_v1',
  },
];

export function simulationSeiFixtures() {
  return FIXTURE_ACTORS.map((actor) => {
    const sei = buildSovereignEconomicIdentity({
      identityId: actor.identityId,
      canonicalSubjectRef: actor.subject,
      actorClassification: actor.classification,
      pseudonymousCommunicationId: actor.commId,
      controllingPrincipalRef: actor.classification === 'AI_AGENT' ? 'principal_alice_1' : null,
      credentialIssuerRefs: [SIM_SEI_ISSUER_DID],
      assuranceClassification: actor.assurance,
      communicationPublicKeys: [
        {
          keyId: `${actor.fixtureId}_auth_key`,
          role: 'COMMUNICATION_AUTHENTICATION',
          publicKeyMultibase: `zsim${actor.fixtureId}auth`,
          keyVersion: 1,
          activatedAt: SIM_NOW,
          revokedAt: null,
        },
      ],
      permittedCommunicationCapabilities: ['ECONOMIC_SIGNAL', 'NEGOTIATION'],
      credentialExpiresAt: asUtcInstant('2027-01-01T00:00:00.000Z'),
      now: SIM_NOW,
    });
    const credential = issuePortableCommunicationCredential({
      issuerDid: SIM_SEI_ISSUER_DID,
      sei,
      deviceCredentialId: `dev_cred_${actor.fixtureId}`,
      communicationAuthenticationKeyId: `${actor.fixtureId}_auth_key`,
      issuedAt: SIM_NOW,
      expiresAt: asUtcInstant('2027-01-01T00:00:00.000Z'),
      signingSecretUtf8: SIM_SEI_SIGNING_SECRET,
    });
    return Object.freeze({ fixtureId: actor.fixtureId, sei, credential });
  });
}