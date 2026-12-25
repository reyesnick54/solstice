/**
 * Partner-side plaintext testimony shapes. Import only from `src/testimony/` (linter-enforced).
 * SunRey never persists these types outside partner envelopes.
 */

export type TestimonyPlaintextMetadataV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.plaintext_meta.v1';
  readonly monthBucket: string;
  readonly sizeClass: 'S' | 'M' | 'L';
}>;