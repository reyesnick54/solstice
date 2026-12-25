/** EvidenceAnchor purposes for testimony vault public metadata (hashes only). */

export function civicTestimonyCustodianSetActivationPurpose(input: {
  readonly custodianSetId: string;
  readonly version: number;
}): string {
  return `cip.testimony.custodian_set.activate:${input.custodianSetId}:v${input.version}`;
}

export function civicTestimonyShareDestructionPurpose(input: {
  readonly testimonyId: string;
  readonly version: number;
  readonly custodianId: string;
}): string {
  return `cip.testimony.share.destroy:${input.testimonyId}:v${input.version}:${input.custodianId}`;
}

export type CivicAnchoredTestimonyCustodianSetActivation = Readonly<{
  readonly schemaId: 'sunrey.civic_integrity.testimony_custodian_set_activation.v1';
  readonly custodianSetId: string;
  readonly version: number;
  readonly setDigest: string;
  readonly activatedAtUtc: string;
  readonly purpose: string;
}>;