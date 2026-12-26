/**
 * SkyRey / CIP formal assurance (Wave 11 P11.3).
 * Bounded verification only — not whole-system formal proof.
 */

export const SKYREY_FORMAL_CLAIM_LANGUAGE = 'model checked within stated bounds' as const;

export const SKYREY_FORMAL_NOT_WHOLE_SYSTEM = true as const;

export type SkyreyVerificationStatus =
  | 'model_checked_within_stated_bounds'
  | 'property_tested'
  | 'implementation_conformance'
  | 'constitution_lint'
  | 'integration_tested'
  | 'not_yet_verified'
  | 'failed'
  | 'blocked';

export type SkyreyVerificationMethod =
  | 'TLA+_executable_twin'
  | 'explicit_state_exploration'
  | 'property_sequence_test'
  | 'implementation_conformance'
  | 'constitution_lint'
  | 'integration_test';

export type SkyreyInvariantRecord = {
  readonly invariantId: string;
  readonly cipInvariant: string;
  readonly formalStatement: string;
  readonly subsystem: string;
  readonly canonicalAuthority: string;
  readonly assumptions: readonly string[];
  readonly verificationMethod: SkyreyVerificationMethod;
  readonly verificationScope: string;
  readonly implementationRefs: readonly string[];
  readonly testRefs: readonly string[];
  readonly verificationStatus: SkyreyVerificationStatus;
  readonly knownLimitations: readonly string[];
};

export type SkyreyInvariantRegistry = {
  readonly schemaVersion: 'sunrey.skyrey.invariant-registry.v1';
  readonly owner: 'packages/civic-integrity/src/assurance';
  readonly reference: 'P11.3';
  readonly claimLanguage: typeof SKYREY_FORMAL_CLAIM_LANGUAGE;
  readonly notWholeSystemVerification: typeof SKYREY_FORMAL_NOT_WHOLE_SYSTEM;
  readonly environment: 'simulation';
  readonly selectedTools: readonly string[];
  readonly invariants: readonly SkyreyInvariantRecord[];
};

export type FormalModelBounds = {
  readonly maxStates: number;
  readonly maxDepth: number;
};

export type PropertyCheckResult = {
  readonly property: string;
  readonly result: 'VERIFIED_WITHIN_MODEL_BOUNDS' | 'COUNTEREXAMPLE_FOUND';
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

export type SkyreyFormalProfileName = 'FORMAL_SMOKE' | 'FORMAL_EXTENDED';

export type SkyreyFormalModelRegistry = {
  readonly schemaVersion: 1;
  readonly owner: 'packages/civic-integrity';
  readonly claimLanguage: typeof SKYREY_FORMAL_CLAIM_LANGUAGE;
  readonly notWholeSystemVerification: typeof SKYREY_FORMAL_NOT_WHOLE_SYSTEM;
  readonly selectedTool: 'TLA+/TLC';
  readonly selectedToolVersion: '1.8.0';
  readonly models: readonly SkyreyFormalModelRegistryRow[];
};

export type SkyreyFormalModelRegistryRow = {
  readonly modelId: string;
  readonly modelVersion: string;
  readonly implementationReferences: readonly string[];
  readonly assumptions: readonly string[];
  readonly stateBounds: Record<string, number | string>;
  readonly properties: readonly string[];
  readonly tool: 'TLA+/TLC';
  readonly toolVersion: '1.8.0';
  readonly lastResult: 'VERIFIED_WITHIN_MODEL_BOUNDS';
  readonly sourceCommit: 'WORKTREE';
  readonly tlaModule: string;
  readonly executableTwin: string;
};

export type SkyreyFormalAssuranceReport = {
  readonly reference: 'P11.3';
  readonly generatedAtUtc: string;
  readonly claimLanguage: typeof SKYREY_FORMAL_CLAIM_LANGUAGE;
  readonly notWholeSystemVerification: true;
  readonly rows: readonly {
    readonly invariantId: string;
    readonly classification: SkyreyVerificationStatus;
    readonly notes: string;
  }[];
  readonly modelResults: readonly ModelCheckResult[];
  readonly qualificationBlocked: boolean;
};