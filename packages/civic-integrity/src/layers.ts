import type { CipInvariantId } from './invariants.ts';

/** Domain layers covered by this package (L1–L4). */
export const CIP_DOMAIN_LAYERS = ['L1_ONTOLOGY', 'L2_PROPOSALS', 'L3_VERIFICATION_GATE', 'L4_APPEND_LOG'] as const;

export type CipDomainLayer = (typeof CIP_DOMAIN_LAYERS)[number];

export type CipLayerDescriptor = Readonly<{
  layer: CipDomainLayer;
  ordinal: 1 | 2 | 3 | 4;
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
});

/**
 * ADR-0053 names L4 **Measures**; Wave 0 `L4_APPEND_LOG` kept for append-only projections.
 * CIP measure computation and governance live under `src/measures/` (ADR-0056).
 */
export const CIP_L4_MEASURES_DESCRIPTOR = Object.freeze({
  layer: 'L4_MEASURES' as const,
  ordinal: 4 as const,
  purpose: 'Domain-level Commitment–Conduct Gap and plural lenses; read-only over graph and gate.',
  invariantIds: Object.freeze([
    'I1_NO_SCORE_LINKED_REWARDS',
    'I2_INSTITUTIONAL_SUBJECTS_ONLY',
    'I4_NO_COMPOSITE_RANKINGS',
    'I6_APPEND_ONLY_REPRODUCIBLE',
  ] as const),
});

export function layerOrdinal(layer: CipDomainLayer): 1 | 2 | 3 | 4 {
  return CIP_LAYER_DESCRIPTORS[layer].ordinal;
}