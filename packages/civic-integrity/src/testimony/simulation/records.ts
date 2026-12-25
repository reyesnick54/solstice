import { createHash } from 'node:crypto';

import type { TestimonyIntakeBundleV1 } from '../envelope.ts';
import { sealTestimonyAtPartner } from '../envelope.ts';
import { encodeTestimonyCellPayload } from '../plaintext/cell-payload.ts';

export type SimulationTestimonyOpenRecord = Readonly<{
  readonly bundle: TestimonyIntakeBundleV1;
  readonly commitmentKey: Uint8Array;
  readonly dataKey: Buffer;
}>;

export function simulationSealTestimonyRecord(input: {
  readonly testimonyId: string;
  readonly partnerId: string;
  readonly custodianSetId: string;
  readonly custodianSetVersion: number;
  readonly monthBucket: string;
  readonly commitmentKey: Uint8Array;
  readonly categoryCode: string;
  readonly regionIso3166_2: string;
  readonly witnessToken: string;
}): SimulationTestimonyOpenRecord {
  const contentSalt = createHash('sha256').update(`salt:${input.testimonyId}`).digest();
  const plaintext = encodeTestimonyCellPayload({
    categoryCode: input.categoryCode,
    regionIso3166_2: input.regionIso3166_2,
    monthBucket: input.monthBucket,
    witnessToken: input.witnessToken,
  });
  const bundle = sealTestimonyAtPartner({
    testimonyId: input.testimonyId,
    partnerId: input.partnerId,
    custodianSetId: input.custodianSetId,
    custodianSetVersion: input.custodianSetVersion,
    monthBucket: input.monthBucket,
    commitmentKey: input.commitmentKey,
    contentSalt,
    plaintext,
  });
  const dataKey = Buffer.from(bundle.dataKeyBase64, 'base64');
  return Object.freeze({ bundle, commitmentKey: input.commitmentKey, dataKey });
}