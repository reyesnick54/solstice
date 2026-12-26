export const FINDINGS_SCHEMA = 'sunrey.skyrey.findings.v1' as const;

export const SKYREY_FINDING_SEVERITIES = Object.freeze([
  'CRITICAL',
  'HIGH',
  'MEDIUM',
  'LOW',
  'INFO',
] as const);

export type SkyreyFindingSeverity = (typeof SKYREY_FINDING_SEVERITIES)[number];

export const SKYREY_FINDING_DISPOSITIONS = Object.freeze([
  'OPEN',
  'FIXED',
  'ACCEPTED_RISK',
  'WONT_FIX',
] as const);

export type SkyreyFindingDisposition = (typeof SKYREY_FINDING_DISPOSITIONS)[number];

export const SKYREY_ACTIVATION_STATES = Object.freeze([
  'ENGINEERING_BASELINE',
  'FINDINGS_TRIAGED',
  'EVIDENCE_ASSEMBLED',
  'COUNSEL_PACKET_ATTACHED',
  'EXTERNAL_AUDIT_READY',
] as const);

export type SkyreyActivationState = (typeof SKYREY_ACTIVATION_STATES)[number];

export type SkyreyRiskAcceptance = {
  readonly approvalReference: string;
  readonly expiryUtc: string;
  readonly approvers: readonly string[];
  readonly rationale: string;
};

export type SkyreyFinding = {
  readonly id: string;
  readonly title: string;
  readonly area: string;
  readonly severity: SkyreyFindingSeverity;
  readonly disposition: SkyreyFindingDisposition;
  readonly summary: string;
  readonly evidenceRefs?: readonly string[];
  readonly regressionTestName?: string;
  readonly riskAcceptance?: SkyreyRiskAcceptance;
};

export type SkyreyFindingsDocument = {
  readonly schema: typeof FINDINGS_SCHEMA;
  readonly packId: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
  readonly activationState: SkyreyActivationState;
  readonly updatedAtUtc: string;
  readonly findings: readonly SkyreyFinding[];
};
