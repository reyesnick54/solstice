export type RestartRecoveryStep = {
  readonly step: number;
  readonly action: string;
  readonly required: boolean;
};

export const FINANCIAL_RESTART_RECOVERY_SEQUENCE: readonly RestartRecoveryStep[] = Object.freeze([
  Object.freeze({ step: 1, action: 'Load last durable operation and workflow state', required: true }),
  Object.freeze({ step: 2, action: 'Verify current Execution Authority and mandate bindings', required: true }),
  Object.freeze({ step: 3, action: 'Identify unresolved external provider outcomes', required: true }),
  Object.freeze({ step: 4, action: 'Recover held reservations; refuse premature release', required: true }),
  Object.freeze({ step: 5, action: 'Resume only eligible operations with valid authority', required: true }),
  Object.freeze({ step: 6, action: 'Query provider before any resubmit', required: true }),
  Object.freeze({ step: 7, action: 'Seal recovery transitions in Evidence Vault', required: true }),
]);

export type RestartRecoveryChecklistResult = {
  readonly steps: readonly RestartRecoveryStep[];
  readonly duplicateExternalSubmissionForbidden: true;
  readonly historicalEvidencePreserved: true;
};

export function financialRestartRecoveryChecklist(): RestartRecoveryChecklistResult {
  return Object.freeze({
    steps: FINANCIAL_RESTART_RECOVERY_SEQUENCE,
    duplicateExternalSubmissionForbidden: true,
    historicalEvidencePreserved: true,
  });
}