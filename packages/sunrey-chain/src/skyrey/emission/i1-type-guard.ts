/**
 * CIP I1 — forbidden field-name fragments on score-blind emission wire types.
 * Used only for compile-time surface checks; not part of consensus payloads.
 */

export const I1_FORBIDDEN_FIELD_FRAGMENTS = Object.freeze([
  'score',
  'measure',
  'lens',
  'rank',
  'gap',
  'index',
] as const);

export type I1ForbiddenFieldFragment = (typeof I1_FORBIDDEN_FIELD_FRAGMENTS)[number];

export function fieldNameViolatesI1(name: string): boolean {
  const lower = name.toLowerCase();
  return I1_FORBIDDEN_FIELD_FRAGMENTS.some((frag) => lower.includes(frag));
}

/** Reject keys whose names would violate I1 if present on emission/settlement structs. */
export type WithoutI1ForbiddenFieldNames<T> = {
  readonly [K in keyof T as K extends string
    ? (Lowercase<K> extends `${string}${I1ForbiddenFieldFragment}${string}` ? never : K)
    : K]: T[K];
};