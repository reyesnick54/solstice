export type CommitmentKind =
  | 'INSTITUTIONAL_STATE'
  | 'ECONOMIC_SETTLEMENT_CAPSULE'
  | 'PROOF_OF_ECONOMIC_INTENT'
  | 'SETTLEMENT_CERTIFICATE'
  | 'VERIFIED_ECONOMIC_RECEIPT'
  | 'ECONOMIC_PERFORMANCE_CERTIFICATE'
  | 'ECONOMIC_CLAIM';

export type CommitmentAuditRow = {
  readonly kind: CommitmentKind;
  readonly domainSeparation: boolean;
  readonly canonicalEncoding: boolean;
  readonly unambiguousFieldBoundaries: boolean;
  readonly hidingWhereRequired: boolean;
  readonly owner: string;
  readonly protocolVersion: string;
};

export const COMMITMENT_AUDIT_REGISTRY: readonly CommitmentAuditRow[] = Object.freeze([
  {
    kind: 'PROOF_OF_ECONOMIC_INTENT',
    domainSeparation: true,
    canonicalEncoding: true,
    unambiguousFieldBoundaries: true,
    hidingWhereRequired: false,
    owner: 'packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent',
    protocolVersion: 'sunrey.sff3.pei.v1',
  },
  {
    kind: 'ECONOMIC_SETTLEMENT_CAPSULE',
    domainSeparation: true,
    canonicalEncoding: true,
    unambiguousFieldBoundaries: true,
    hidingWhereRequired: false,
    owner: 'packages/payments/src/prism-economic-settlement-capsule',
    protocolVersion: 'sunrey.sff3.prism.economic-settlement-capsule.v1',
  },
  {
    kind: 'VERIFIED_ECONOMIC_RECEIPT',
    domainSeparation: true,
    canonicalEncoding: true,
    unambiguousFieldBoundaries: true,
    hidingWhereRequired: true,
    owner: 'packages/sovereign-financial-fabric/src/nexus/verified-economic-receipt',
    protocolVersion: 'sunrey.sff3.ver.v1',
  },
  {
    kind: 'SETTLEMENT_CERTIFICATE',
    domainSeparation: true,
    canonicalEncoding: true,
    unambiguousFieldBoundaries: true,
    hidingWhereRequired: false,
    owner: 'packages/sovereign-financial-fabric/src/atlas',
    protocolVersion: 'sunrey.sff3.atlas.v1',
  },
  {
    kind: 'INSTITUTIONAL_STATE',
    domainSeparation: true,
    canonicalEncoding: true,
    unambiguousFieldBoundaries: true,
    hidingWhereRequired: false,
    owner: 'packages/sovereign-financial-fabric/src/atlas',
    protocolVersion: 'sunrey.sff3.atlas.mdcs.v1',
  },
  {
    kind: 'ECONOMIC_PERFORMANCE_CERTIFICATE',
    domainSeparation: true,
    canonicalEncoding: true,
    unambiguousFieldBoundaries: true,
    hidingWhereRequired: false,
    owner: 'packages/sovereign-financial-fabric/src/nexus/verified-delivery',
    protocolVersion: 'sunrey.sff3.verified-delivery.v1',
  },
  {
    kind: 'ECONOMIC_CLAIM',
    domainSeparation: true,
    canonicalEncoding: true,
    unambiguousFieldBoundaries: true,
    hidingWhereRequired: false,
    owner: 'packages/sunrey-chain/src/productive',
    protocolVersion: 'sunrey.productive.claim.v1',
  },
]);

export function commitmentAuditPasses(): boolean {
  return COMMITMENT_AUDIT_REGISTRY.every(
    (row) => row.domainSeparation && row.canonicalEncoding && row.unambiguousFieldBoundaries,
  );
}