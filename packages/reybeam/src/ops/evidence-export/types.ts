export const REYBEAM_AUDITOR_EVIDENCE_EXPORT_FORMAT_VERSION =
  'reybeam.auditor-evidence/v1' as const;

/** Canonical WORM evidence row shape (matches `packages/evidence` EvidenceRecord). */
export type ReyBeamWormEvidenceRecord = Readonly<{
  readonly seq: string;
  readonly evidenceId: string;
  readonly kind: string;
  readonly payload: unknown;
  readonly payloadSha256: string;
  readonly prevRecordSha256: string;
  readonly recordSha256: string;
  readonly sealedAt: string;
}>;

export type ReyBeamTransferEvidenceAnchor = Readonly<{
  readonly transactionId: string;
  readonly customerId: string;
  readonly jurisdiction: string;
  readonly policyVersion: string;
  readonly objectKey?: string;
  readonly objectId?: string;
}>;

export type ReyBeamEvidenceIndexKeys = Readonly<{
  readonly evidenceId: string;
  readonly customerIds: readonly string[];
  readonly transactionIds: readonly string[];
  readonly jurisdictions: readonly string[];
  readonly policyVersions: readonly string[];
  readonly objectKeys: readonly string[];
  readonly objectIds: readonly string[];
  readonly referencedEvidenceIds: readonly string[];
}>;

export type ProofCarryingFinancialEvent = Readonly<{
  readonly seq: string;
  readonly evidenceId: string;
  readonly kind: string;
  readonly sealedAt: string;
  readonly recordSha256: string;
  readonly settlementPosted: boolean;
  readonly kernelStatus: string | null;
  readonly policyVersion: string | null;
  readonly jurisdiction: string | null;
  readonly permissionNarrative: string;
  readonly payload: unknown;
}>;

export type ReyBeamAuditorEvidenceExport = Readonly<{
  readonly formatVersion: typeof REYBEAM_AUDITOR_EVIDENCE_EXPORT_FORMAT_VERSION;
  readonly anchor: ReyBeamTransferEvidenceAnchor;
  readonly chainVerified: boolean;
  readonly settlementPosted: boolean;
  readonly pcfeChain: readonly ProofCarryingFinancialEvent[];
  readonly indexedEvidenceIds: readonly string[];
}>;

export type ReyBeamEvidenceVaultReadPort = Readonly<{
  list: () => readonly ReyBeamWormEvidenceRecord[];
  verifyChain: () => { readonly ok: true; readonly length: number };
}>;