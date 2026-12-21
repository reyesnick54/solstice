/** L0 source snapshot view for L1 commitment byte-span checks (Wave 4). */

export type CivicEvidenceSnapshotRecord = Readonly<{
  readonly snapshotId: string;
  readonly sourceId: string;
  readonly snapshotDigest: string;
  /** Raw artefact bytes (immutable after admission). */
  readonly content: Uint8Array;
  readonly quarantined: boolean;
  readonly quarantineReasonCode: string | null;
  /** True when anchored on SunRey Chain via EvidenceAnchor. */
  readonly anchored: boolean;
  readonly anchoredAtUtc: string | null;
}>;