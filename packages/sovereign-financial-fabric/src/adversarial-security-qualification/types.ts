export type FindingSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFORMATIONAL';

export type FindingStatus = 'OPEN' | 'REMEDIATED' | 'ACCEPTED_WITH_RESTRICTION' | 'FALSE_POSITIVE';

export type SecurityFinding = {
  readonly findingId: string;
  readonly affectedSubsystem: string;
  readonly severity: FindingSeverity;
  readonly preconditions: string;
  readonly financialOrPrivacyImpact: string;
  readonly reproductionEvidence: string;
  readonly rootCause: string;
  readonly requiredRemediation: string;
  readonly status: FindingStatus;
  readonly verificationResults: string;
};

export type SuiteScenarioResult = {
  readonly scenarioId: string;
  readonly enforced: boolean;
  readonly code: string | null;
  readonly detail: string;
};

export type QualificationSuiteReport = {
  readonly suiteId: string;
  readonly title: string;
  readonly scenarios: readonly SuiteScenarioResult[];
  readonly ok: boolean;
};

export type ThreatControlMapping = {
  readonly threatId: string;
  readonly actorClass: string;
  readonly assets: readonly string[];
  readonly trustBoundary: string;
  readonly requiredPrivileges: readonly string[];
  readonly interfaces: readonly string[];
  readonly preventiveControls: readonly string[];
  readonly detectiveControls: readonly string[];
  readonly recoveryControls: readonly string[];
  readonly verificationEvidence: readonly string[];
};