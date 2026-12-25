/**
 * Partner-side plaintext — must not be exported from @solstice/civic-integrity testimony index.
 * Never logged, hashed into public artefacts, or sent to models.
 */

export type TestimonyPlaintextPayload = Readonly<{
  readonly narrativeUtf8: Uint8Array;
  readonly firstLevelAdminRegionIso3166_2: string;
}>;