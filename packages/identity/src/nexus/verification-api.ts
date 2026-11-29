import type { UtcInstant } from '../../../domain/src/time.ts';
import { verifyPortableCommunicationCredential, type PortableCommunicationCredential } from './credential.ts';
import type { SeiRevocationRegistry } from './revocation.ts';
import type { SovereignEconomicIdentity } from './types.ts';

export type SeiVerificationRequest = {
  readonly credential: PortableCommunicationCredential;
  readonly sei: SovereignEconomicIdentity;
  readonly now: UtcInstant;
  readonly signingSecretUtf8: string;
  readonly relayId: string;
};

export type SeiVerificationResult =
  | {
      readonly ok: true;
      readonly assuranceClassification: SovereignEconomicIdentity['assuranceClassification'];
      readonly permittedCapabilities: readonly string[];
      readonly financialAuthorizationGranted: false;
    }
  | { readonly ok: false; readonly code: string };

export function createSeiVerificationApi(revocations: SeiRevocationRegistry) {
  return Object.freeze({
    async verifyParticipant(input: SeiVerificationRequest): Promise<SeiVerificationResult> {
      if (input.sei.grantsExecutionAuthority !== false) {
        return { ok: false, code: 'SEI_IMPLIES_EXECUTION_AUTHORITY' };
      }
      const stale = revocations.failClosedIfStale({
        targetRef: input.sei.identityId,
        sensitive: true,
        nowMs: Date.parse(input.now),
      });
      if (!stale.ok) {
        return { ok: false, code: stale.code };
      }
      if (stale.revoked || input.sei.revoked) {
        return { ok: false, code: 'REVOKED_COMMUNICATION_KEY' };
      }
      const verified = verifyPortableCommunicationCredential({
        credential: input.credential,
        expectedCommunicationId: input.sei.pseudonymousCommunicationId,
        now: input.now,
        signingSecretUtf8: input.signingSecretUtf8,
        revoked: stale.revoked,
      });
      if (!verified.ok) {
        return { ok: false, code: verified.code };
      }
      return Object.freeze({
        ok: true,
        assuranceClassification: input.sei.assuranceClassification,
        permittedCapabilities: Object.freeze([...input.sei.permittedCommunicationCapabilities]),
        financialAuthorizationGranted: false,
      });
    },
  });
}

export type NexusSeiVerificationSdk = ReturnType<typeof createSeiVerificationApi>;