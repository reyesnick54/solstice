/** Versioned catalogue of official-record conduct event kinds (Wave 4 L1). */

export const CIP_CONDUCT_EVENT_KIND_CATALOGUE_VERSION = 'cip.conduct.event_kind.v1' as const;

export const CIP_CONDUCT_EVENT_KINDS_V1 = Object.freeze([
  'ENACTMENT',
  'PUBLICATION',
  'BUDGET_EXECUTION_FIGURE',
  'PROCUREMENT_AWARD',
  'STATISTICAL_RELEASE',
  'AUDIT_FINDING',
] as const);

export type CipConductEventKindV1 = (typeof CIP_CONDUCT_EVENT_KINDS_V1)[number];

const KIND_SET_V1 = new Set<string>(CIP_CONDUCT_EVENT_KINDS_V1);

export function assertCipConductEventKind(
  catalogueVersion: string,
  eventKind: string,
): asserts eventKind is CipConductEventKindV1 {
  if (catalogueVersion !== CIP_CONDUCT_EVENT_KIND_CATALOGUE_VERSION) {
    throw new TypeError(`unsupported conduct event catalogue ${catalogueVersion}`);
  }
  if (!KIND_SET_V1.has(eventKind)) {
    throw new TypeError(`unknown conduct event kind ${eventKind} for ${catalogueVersion}`);
  }
}

export function isCipConductEventKindV1(eventKind: string): eventKind is CipConductEventKindV1 {
  return KIND_SET_V1.has(eventKind);
}