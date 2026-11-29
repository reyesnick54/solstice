/**
 * SFF3-055 — formal assurance types for monetary, accounting, custody, and settlement invariants.
 * Bounded verification only; not whole-system formal proof.
 */

export const SFF3_FORMAL_CLAIM_LANGUAGE = 'model checked within stated bounds' as const;

export const SFF3_FORMAL_NOT_WHOLE_SYSTEM = true as const;

export type Sff3VerificationStatus =
  | 'formally_verified_under_stated_assumptions'
  | 'model_checked_within_stated_bounds'
  | 'property_tested'
  | 'integration_tested'
  | 'runtime_monitored'
  | 'not_yet_verified'
  | 'failed'
  | 'blocked';

export type Sff3VerificationMethod =
  | 'TLA+_executable_twin'
  | 'explicit_state_exploration'
  | 'property_sequence_test'
  | 'implementation_conformance'
  | 'integration_test'
  | 'runtime_monitor'
  | 'constitution_lint'
  | 'external_review_required';

export type Sff3InvariantRecord = {
  readonly invariantId: string;
  readonly formalStatement: string;
  readonly subsystem: string;
  readonly canonicalAuthority: string;
  readonly assumptions: readonly string[];
  readonly verificationMethod: Sff3VerificationMethod;
  readonly verificationScope: string;
  readonly implementationRefs: readonly string[];
  readonly testRefs: readonly string[];
  readonly verificationStatus: Sff3VerificationStatus;
  readonly knownLimitations: readonly string[];
};

export type Sff3InvariantRegistry = {
  readonly schemaVersion: 'sunrey.sff3.invariant-registry.v1';
  readonly owner: 'packages/sovereign-financial-fabric/src/formal-assurance';
  readonly reference: 'SFF3-055';
  readonly claimLanguage: typeof SFF3_FORMAL_CLAIM_LANGUAGE;
  readonly notWholeSystemVerification: typeof SFF3_FORMAL_NOT_WHOLE_SYSTEM;
  readonly environment: 'simulation';
  readonly selectedTools: readonly string[];
  readonly invariants: readonly Sff3InvariantRecord[];
};

export type Sff3CounterexampleReport = {
  readonly invariantId: string;
  readonly initialState: string;
  readonly inputSequence: readonly string[];
  readonly violatingTransition: string;
  readonly expectedProperty: string;
  readonly actualOutcome: string;
  readonly implementationRef: string;
  readonly reproduction: string;
};

export type Sff3FormalAssuranceClassification =
  | 'formally_verified_under_stated_assumptions'
  | 'model_checked_within_stated_bounds'
  | 'property_tested'
  | 'integration_tested'
  | 'runtime_monitored'
  | 'not_yet_verified'
  | 'failed'
  | 'blocked';

export type Sff3FormalAssuranceReportRow = {
  readonly invariantId: string;
  readonly classification: Sff3FormalAssuranceClassification;
  readonly notes: string;
};

export type Sff3FormalAssuranceReport = {
  readonly reference: 'SFF3-055';
  readonly generatedAtUtc: string;
  readonly claimLanguage: typeof SFF3_FORMAL_CLAIM_LANGUAGE;
  readonly notWholeSystemVerification: true;
  readonly rows: readonly Sff3FormalAssuranceReportRow[];
  readonly criticalFailed: readonly string[];
  readonly releaseQualificationBlocked: boolean;
};

export type Sff3InventoryRow = {
  readonly category: string;
  readonly artifact: string;
  readonly owner: string;
  readonly reusableForSff3: boolean;
  readonly notes: string;
};

export type FormalModelBounds = {
  readonly maxStates: number;
  readonly maxDepth: number;
  readonly maxAgents?: number;
};

export type PropertyCheckResult = {
  readonly property: string;
  readonly result: 'VERIFIED_WITHIN_MODEL_BOUNDS' | 'COUNTEREXAMPLE_FOUND';
  readonly statesExplored: number;
  readonly counterexampleRef: string | null;
};

export type ModelCheckResult = {
  readonly modelId: string;
  readonly modelVersion: string;
  readonly tool: string;
  readonly bounds: FormalModelBounds;
  readonly properties: readonly PropertyCheckResult[];
  readonly statesExplored: number;
  readonly result: 'VERIFIED_WITHIN_MODEL_BOUNDS' | 'COUNTEREXAMPLE_FOUND';
  readonly counterexampleRef: string | null;
};