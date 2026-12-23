export const SIMULATION_ISSUER_LINKABLE = 'SIMULATION_ISSUER_LINKABLE' as const;

export type SimulatedCredentialLinkMode = typeof SIMULATION_ISSUER_LINKABLE;

/** Wave 6 placeholder until Wave 7 BBS+ credentials. */
export type SimulatedVerifierCredentialV1 = Readonly<{
  readonly issuerMode: SimulatedCredentialLinkMode;
  readonly epochPseudonym: string;
  /** Signed viewpoint coordinate for bridging fold (Q32.32 integer string). */
  readonly viewpointQ32: string;
  readonly issuedAtUtc: string;
}>;

export type SimulatedCredentialPort = Readonly<{
  verifyViewpointBinding(credential: SimulatedVerifierCredentialV1): bigint;
}>;

export function createSimulationIssuerCredentialPort(): SimulatedCredentialPort {
  return Object.freeze({
    verifyViewpointBinding(credential: SimulatedVerifierCredentialV1): bigint {
      if (credential.issuerMode !== SIMULATION_ISSUER_LINKABLE) {
        throw new Error('unsupported credential issuer mode');
      }
      if (credential.viewpointQ32.length === 0) {
        throw new TypeError('viewpointQ32 required');
      }
      const viewpoint = BigInt(credential.viewpointQ32);
      return viewpoint;
    },
  });
}