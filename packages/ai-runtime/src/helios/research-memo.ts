import { err, ok, type Result } from '../../../domain/src/result.ts';

export const HELIOS_RESEARCH_MEMO_SCHEMA = 'sunrey.helios.research-memo.v1' as const;

export const HELIOS_RESEARCH_CONFIDENCE_CLASSES = ['LOW', 'MEDIUM', 'HIGH', 'INCONCLUSIVE'] as const;
export type HeliosResearchConfidenceClass = (typeof HELIOS_RESEARCH_CONFIDENCE_CLASSES)[number];

export type HeliosResearchMemo = {
  readonly schemaVersion: typeof HELIOS_RESEARCH_MEMO_SCHEMA;
  readonly thesis: string;
  readonly evidenceRefs: readonly string[];
  readonly risks: readonly string[];
  readonly horizon: string;
  readonly confidenceClass: HeliosResearchConfidenceClass;
};

export type HeliosResearchScreeningMemo = {
  readonly schemaVersion: 'sunrey.helios.research-screen.v1';
  readonly toolIds: readonly string[];
  readonly notes: string | null;
};

export function parseHeliosResearchMemo(value: unknown): Result<HeliosResearchMemo, string> {
  if (!value || typeof value !== 'object') {
    return err('research memo must be an object');
  }
  const root = value as Record<string, unknown>;
  if (root.schemaVersion !== HELIOS_RESEARCH_MEMO_SCHEMA) {
    return err('unsupported research memo schema');
  }
  if (typeof root.thesis !== 'string' || root.thesis.length === 0) {
    return err('thesis is required');
  }
  if (typeof root.horizon !== 'string' || root.horizon.length === 0) {
    return err('horizon is required');
  }
  if (!HELIOS_RESEARCH_CONFIDENCE_CLASSES.includes(root.confidenceClass as HeliosResearchConfidenceClass)) {
    return err('confidenceClass is invalid');
  }
  const evidenceRefs = stringArray(root.evidenceRefs, 'evidenceRefs');
  if (!evidenceRefs.ok) {
    return evidenceRefs;
  }
  const risks = stringArray(root.risks, 'risks');
  if (!risks.ok) {
    return risks;
  }
  return ok(Object.freeze({
    schemaVersion: HELIOS_RESEARCH_MEMO_SCHEMA,
    thesis: root.thesis,
    evidenceRefs: evidenceRefs.value,
    risks: risks.value,
    horizon: root.horizon,
    confidenceClass: root.confidenceClass as HeliosResearchConfidenceClass,
  }));
}

export function parseHeliosResearchScreening(value: unknown): Result<HeliosResearchScreeningMemo, string> {
  if (!value || typeof value !== 'object') {
    return err('screening output must be an object');
  }
  const root = value as Record<string, unknown>;
  if (root.schemaVersion !== 'sunrey.helios.research-screen.v1') {
    return err('unsupported screening schema');
  }
  const toolIds = stringArray(root.toolIds, 'toolIds');
  if (!toolIds.ok) {
    return toolIds;
  }
  const notes = root.notes === null || root.notes === undefined ? null : typeof root.notes === 'string' ? root.notes : null;
  return ok(Object.freeze({
    schemaVersion: 'sunrey.helios.research-screen.v1',
    toolIds: toolIds.value,
    notes,
  }));
}

function stringArray(
  value: unknown,
  field: string,
): Result<readonly string[], string> {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
    return err(`${field} must be a string array`);
  }
  return ok(Object.freeze([...value]));
}

export function researchMemoPromptInstruction(): string {
  return [
    'Return a single JSON object with schema sunrey.helios.research-memo.v1 containing:',
    'thesis (string), evidenceRefs (string[]), risks (string[]), horizon (string),',
    'confidenceClass (LOW|MEDIUM|HIGH|INCONCLUSIVE). No prose outside JSON.',
  ].join(' ');
}

export function researchScreeningPromptInstruction(): string {
  return [
    'Return JSON with schema sunrey.helios.research-screen.v1 containing toolIds (string[])',
    'from the permitted tool list and optional notes. No prose outside JSON.',
  ].join(' ');
}