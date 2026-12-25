import type { TestimonyCustodianSetRecord, TestimonyPartnerRegistration, TestimonyPublicCommitment } from './types-public.ts';
import type { TestimonyAuditEventV1 } from './audit-trail.ts';

export type TestimonyVaultPorts = Readonly<{
  readonly partners: TestimonyPartnerPort;
  readonly intake: TestimonyIntakePort;
  readonly anchors: TestimonyAnchorPort;
  readonly custodianSets: TestimonyCustodianSetPort;
  readonly audit: TestimonyAuditPort;
  readonly keys: TestimonyKeyPort;
}>;

export type TestimonyPartnerPort = Readonly<{
  readonly register: (row: TestimonyPartnerRegistration) => Promise<void>;
  readonly get: (partnerId: string) => Promise<TestimonyPartnerRegistration | null>;
}>;

export type TestimonyIntakePort = Readonly<{
  readonly saveSealed: (row: TestimonyPublicCommitment) => Promise<void>;
}>;

export type TestimonyAnchorPort = Readonly<{
  readonly anchor: (commitment: TestimonyPublicCommitment, anchorDigest: string) => Promise<void>;
}>;

export type TestimonyCustodianSetPort = Readonly<{
  readonly save: (row: TestimonyCustodianSetRecord) => Promise<void>;
  readonly getActive: (custodianSetId: string) => Promise<TestimonyCustodianSetRecord | null>;
}>;

export type TestimonyAuditPort = Readonly<{
  readonly append: (event: TestimonyAuditEventV1) => Promise<void>;
  readonly list: () => Promise<readonly TestimonyAuditEventV1[]>;
}>;

export type TestimonyKeyPort = Readonly<{
  readonly generateKeyPair: () => Promise<{ readonly publicKey: Uint8Array; readonly secretKey: Uint8Array }>;
}>;