import { civicRecordDigest } from '../../codec/hash.ts';

export type FoldedBridgingModelV1 = Readonly<{
  readonly schemaVersion: 'cip.folded_bridging_model.v1';
  readonly claimId: string;
  readonly epochId: string;
  readonly parameterSetVersion: string;
  readonly coreInterceptQ32: string;
  readonly viewpointSlopes: readonly { readonly pseudonym: string; readonly slopeQ32: string }[];
}>;

export function foldedBridgingModelDigest(model: FoldedBridgingModelV1): string {
  return civicRecordDigest('sunrey/civic/bridging_model/v1', model);
}