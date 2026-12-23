export const LENS_VERSIONS_ANCHOR_SCHEMA = 'sunrey.civic_integrity.lens_versions.v1' as const;

export type AnchoredLensVersionRow = Readonly<{
  readonly lensId: string;
  readonly version: string;
  readonly specDigest: string;
  readonly methodDigest: string;
  readonly approvedBy: string;
  readonly status: 'APPROVED' | 'RETIRED';
}>;

export type LensVersionsAnchorPayload = Readonly<{
  readonly schemaId: typeof LENS_VERSIONS_ANCHOR_SCHEMA;
  readonly anchorId: string;
  readonly anchoredAtUtc: string;
  readonly versions: readonly AnchoredLensVersionRow[];
}>;

export function buildLensVersionsAnchorPayload(input: {
  readonly anchorId: string;
  readonly anchoredAtUtc: string;
  readonly versions: readonly AnchoredLensVersionRow[];
}): LensVersionsAnchorPayload {
  if (input.versions.length === 0) {
    throw new TypeError('lens versions anchor requires at least one version');
  }
  return Object.freeze({
    schemaId: LENS_VERSIONS_ANCHOR_SCHEMA,
    anchorId: input.anchorId,
    anchoredAtUtc: input.anchoredAtUtc,
    versions: Object.freeze([...input.versions]),
  });
}