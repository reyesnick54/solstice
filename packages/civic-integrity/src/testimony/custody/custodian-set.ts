import { asCustodianSetId, type CustodianSetId } from '../aggregation/brands.ts';

export const TESTIMONY_CUSTODIAN_SET_SCHEMA = 'sunrey.civic_integrity.testimony.custodian_set.v1' as const;

export type TestimonyCustodianMember = Readonly<{
  readonly custodianId: string;
  readonly jurisdictionIso3166_1_alpha2: string;
  readonly shareIndex: number;
}>;

export type TestimonyCustodianSet = Readonly<{
  readonly schemaId: typeof TESTIMONY_CUSTODIAN_SET_SCHEMA;
  readonly custodianSetId: CustodianSetId;
  readonly version: number;
  readonly threshold: number;
  readonly members: readonly TestimonyCustodianMember[];
  readonly legalReviewState: 'RESEARCH_REQUIRED';
}>;

export function defineTestimonyCustodianSet(input: {
  readonly custodianSetId: string;
  readonly version: number;
  readonly threshold: number;
  readonly members: readonly TestimonyCustodianMember[];
}): TestimonyCustodianSet {
  const custodianSetId = asCustodianSetId(input.custodianSetId);
  if (input.threshold < 2) {
    throw new TypeError('threshold must be >= 2');
  }
  if (input.members.length < input.threshold) {
    throw new TypeError('member count below threshold');
  }
  const indices = new Set<number>();
  const jurisdictions = new Set<string>();
  for (const member of input.members) {
    if (indices.has(member.shareIndex)) {
      throw new TypeError('duplicate shareIndex');
    }
    indices.add(member.shareIndex);
    jurisdictions.add(member.jurisdictionIso3166_1_alpha2);
  }
  if (![...indices].every((x) => x >= 1 && x <= input.members.length)) {
    throw new TypeError('shareIndex must be 1..n');
  }
  return Object.freeze({
    schemaId: TESTIMONY_CUSTODIAN_SET_SCHEMA,
    custodianSetId,
    version: input.version,
    threshold: input.threshold,
    members: Object.freeze([...input.members]),
    legalReviewState: 'RESEARCH_REQUIRED',
  });
}

export function custodianSetCoversJurisdictions(
  set: TestimonyCustodianSet,
  requiredJurisdictions: readonly string[],
): boolean {
  const present = new Set(set.members.map((m) => m.jurisdictionIso3166_1_alpha2));
  return requiredJurisdictions.every((j) => present.has(j));
}