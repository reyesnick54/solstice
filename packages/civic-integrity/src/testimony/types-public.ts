/** Public testimony metadata — never victim/perpetrator identity or free text. */

export type TestimonyMonthBucket = `${number}-${string}`;

export type TestimonyPublicCommitment = Readonly<{
  readonly commitmentDigest: string;
  readonly partnerId: string;
  readonly custodianSetId: string;
  readonly custodianSetVersion: number;
  readonly monthBucket: TestimonyMonthBucket;
}>;

export type TestimonyPartnerRegistration = Readonly<{
  readonly partnerId: string;
  readonly agreementDigest: string;
  readonly registeredAtUtc: string;
}>;

export type TestimonyCustodianSetRecord = Readonly<{
  readonly custodianSetId: string;
  readonly version: number;
  readonly custodianOrgIds: readonly string[];
  readonly jurisdictionCodes: readonly string[];
  readonly active: boolean;
}>;