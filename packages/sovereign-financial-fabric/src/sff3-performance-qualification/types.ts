export type MatrixDisposition =
  | 'PASSED'
  | 'FAILED'
  | 'PARTIALLY_VERIFIED'
  | 'NOT_TESTED'
  | 'BLOCKED'
  | 'NOT_APPLICABLE';

export type QualificationMatrixRow = {
  readonly requirementId: string;
  readonly category: string;
  readonly description: string;
  readonly disposition: MatrixDisposition;
  readonly evidenceRef: string | null;
  readonly notes: readonly string[];
};

export type Sff3WorkloadProfileId =
  | 'consumer_account_activity'
  | 'consumer_payments'
  | 'native_exchange_activity'
  | 'institutional_treasury'
  | 'merchant_settlement'
  | 'international_payments'
  | 'private_messaging'
  | 'agent_commercial_negotiation'
  | 'productive_machine_communications'
  | 'mixed_economic_commerce';

export type ScalingEstimateClass = 'MEASURED' | 'ESTIMATE';

export type InfrastructureScalingNote = {
  readonly dimension: string;
  readonly class: ScalingEstimateClass;
  readonly observation: string;
};

export type Sff3QualificationReport = {
  readonly schemaVersion: 'sunrey.sff3-059-qualification.v1';
  readonly reference: 'SFF3-059';
  readonly measured: true;
  readonly environment: Record<string, unknown>;
  readonly workloadProfiles: readonly Sff3WorkloadProfileId[];
  readonly suites: readonly Record<string, unknown>[];
  readonly matrix: readonly QualificationMatrixRow[];
  readonly releaseBlockers: readonly string[];
  readonly bottlenecks: readonly string[];
  readonly scalingNotes: readonly InfrastructureScalingNote[];
  readonly independentAuditRequirements: readonly string[];
  readonly securityQualificationSummary: string;
};