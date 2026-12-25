export type TestimonyCustodianKeyPackageV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.custodian_key_package.v1';
  readonly ceremonyId: string;
  readonly custodianSetId: string;
  readonly version: number;
  readonly custodianId: string;
  readonly kemPublicKeyBase64: string;
  readonly ed25519PublicKeyHex: string;
  readonly proofOfPossessionHex: string;
}>;

export type TestimonyDecapsulationChallengeV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.decaps_challenge.v1';
  readonly challengeId: string;
  readonly kemCiphertextBase64: string;
}>;

export type TestimonyDecapsulationProofV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.decaps_proof.v1';
  readonly challengeId: string;
  readonly custodianId: string;
  readonly proofHex: string;
}>;

export type TestimonyCustodianSetActivationV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.custodian_set_activation.v1';
  readonly ceremonyId: string;
  readonly custodianSetId: string;
  readonly version: number;
  readonly setDigest: string;
  readonly keyPackages: readonly TestimonyCustodianKeyPackageV1[];
  readonly decapsulationProofs: readonly TestimonyDecapsulationProofV1[];
  readonly custodianSignaturesHex: Readonly<Record<string, string>>;
  readonly operatorApprovals: readonly string[];
  readonly activatedAtUtc: string;
}>;

export type TestimonyOperatorApprovalV1 = Readonly<{
  readonly operatorId: string;
  readonly approvedAtUtc: string;
}>;

export type ShareDestructionAttestationV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.share_destruction.v1';
  readonly testimonyId: string;
  readonly version: number;
  readonly custodianId: string;
  readonly destroyedAtUtc: string;
  readonly signatureHex: string;
}>;