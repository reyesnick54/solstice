import type { CipInvariantId } from './invariants.ts';

/** Domain layers covered by this package (L1–L4 plus L4 measures descriptor; see ADR-0056). */
export const CIP_DOMAIN_LAYERS = [
  'L1_ONTOLOGY',
  'L2_PROPOSALS',
  'L3_VERIFICATION_GATE',
  'L4_APPEND_LOG',
  'L4_MEASURES',
] as const;

export type CipDomainLayer = (typeof CIP_DOMAIN_LAYERS)[number];

export type CipLayerDescriptor = Readonly<{
  layer: CipDomainLayer;
  ordinal: 1 | 2 | 3 | 4 | 5;
  purpose: string;
  invariantIds: readonly CipInvariantId[];
}>;

export const CIP_LAYER_DESCRIPTORS: Readonly<Record<CipDomainLayer, CipLayerDescriptor>> = Object.freeze({
  L1_ONTOLOGY: Object.freeze({
    layer: 'L1_ONTOLOGY',
    ordinal: 1,
    purpose: 'Institutional subjects and public-record claim shapes.',
    invariantIds: Object.freeze(['I2_INSTITUTIONAL_SUBJECTS_ONLY', 'I6_APPEND_ONLY_REPRODUCIBLE'] as const),
  }),
  L2_PROPOSALS: Object.freeze({
    layer: 'L2_PROPOSALS',
    ordinal: 2,
    purpose: 'Verification proposals; AI output is non-authoritative.',
    invariantIds: Object.freeze(['I5_AI_PROPOSES_GATE_DECIDES'] as const),
  }),
  L3_VERIFICATION_GATE: Object.freeze({
    layer: 'L3_VERIFICATION_GATE',
    ordinal: 3,
    purpose: 'Deterministic gate that applies status transitions and right-of-reply.',
    invariantIds: Object.freeze(['I5_AI_PROPOSES_GATE_DECIDES', 'I7_RIGHT_OF_REPLY'] as const),
  }),
  L4_APPEND_LOG: Object.freeze({
    layer: 'L4_APPEND_LOG',
    ordinal: 4,
    purpose: 'Append-only event projections reproducible at a boundary timestamp.',
    invariantIds: Object.freeze(['I6_APPEND_ONLY_REPRODUCIBLE'] as const),
  }),
  L4_MEASURES: Object.freeze({
    layer: 'L4_MEASURES',
    ordinal: 5,
    purpose:
      'Domain-level measures, plural lenses, and methodology board decisions (ADR-0053 L4; ADR-0056). Not person scores.',
    invariantIds: Object.freeze(['I1_NO_SCORE_LINKED_REWARDS', 'I4_NO_COMPOSITE_RANKINGS', 'I6_APPEND_ONLY_REPRODUCIBLE'] as const),
  }),
});

export function layerOrdinal(layer: CipDomainLayer): 1 | 2 | 3 | 4 | 5 {
  return CIP_LAYER_DESCRIPTORS[layer].ordinal;
}