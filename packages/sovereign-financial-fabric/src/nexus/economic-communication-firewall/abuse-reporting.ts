import { sealAbuseReport } from './evidence-integration.ts';
import type { EcfEvidenceSealer } from './types.ts';

export type EcfAbuseReport = {
  readonly reportId: string;
  readonly reporterRef: string;
  readonly subjectRef: string;
  readonly messageRef: string | null;
  readonly category: string;
  readonly createdAt: string;
  readonly evidenceId: string | null;
};

const ALLOWED_DISCLOSURE_FIELDS = [
  'messageRef',
  'subjectRef',
  'securityClassification',
  'decisionReasonCodes',
  'credentialVerificationStatus',
] as const;

export function fileAbuseReport(input: {
  readonly reportId: string;
  readonly reporterRef: string;
  readonly subjectRef: string;
  readonly messageRef: string | null;
  readonly category: string;
  readonly createdAt: string;
  readonly evidence?: EcfEvidenceSealer;
  readonly investigationFields: readonly string[];
}): EcfAbuseReport {
  const disclosed = input.investigationFields.filter((f) =>
    (ALLOWED_DISCLOSURE_FIELDS as readonly string[]).includes(f),
  );
  const evidenceId =
    input.evidence !== undefined
      ? sealAbuseReport(input.evidence, {
          reportId: input.reportId,
          reporterRef: input.reporterRef,
          subjectRef: input.subjectRef,
          messageRef: input.messageRef,
          category: input.category,
          disclosedFields: disclosed,
        })
      : null;
  return Object.freeze({
    reportId: input.reportId,
    reporterRef: input.reporterRef,
    subjectRef: input.subjectRef,
    messageRef: input.messageRef,
    category: input.category,
    createdAt: input.createdAt,
    evidenceId,
  });
}