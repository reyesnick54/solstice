import {
  CIVIC_FORBIDDEN_SUBJECT_TYPES,
  CIVIC_NATURAL_PERSON_SUBJECT_FIELD_DENYLIST,
  CIVIC_POLITICAL_DATA_FIELD_DENYLIST,
} from './denylist.ts';
import type { CegEdge } from './edges.ts';
import type { CegClaimNode, CegCommitmentNode, CegNode, CegSubjectNode } from './nodes.ts';
import { extractBitemporalTimes, recordedAtNotBeforeKnowableAt } from './time.ts';

export type CegValidationCode =
  | 'INVALID_SUBJECT_TYPE'
  | 'NATURAL_PERSON_SUBJECT_FIELD'
  | 'RECORDED_BEFORE_KNOWABLE'
  | 'CLAIM_WITHOUT_EVIDENCE'
  | 'COMMITMENT_WITHOUT_BYTE_SPAN'
  | 'POLITICAL_DATA_FIELD'
  | 'INVALID_BYTE_SPAN'
  | 'INVALID_NODE_KIND';

export type CegValidationIssue = {
  readonly code: CegValidationCode;
  readonly path: string;
  readonly detail: string;
};

export type CegValidationResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly issues: readonly CegValidationIssue[] };

const ALLOWED_SUBJECT_TYPES = new Set(['PUBLIC_AUTHORITY', 'INSTITUTION', 'JURISDICTION']);

function issue(code: CegValidationCode, path: string, detail: string): CegValidationIssue {
  return Object.freeze({ code, path, detail });
}

function sortIssues(issues: CegValidationIssue[]): readonly CegValidationIssue[] {
  return Object.freeze(
    [...issues].sort((a, b) => {
      const codeCmp = a.code.localeCompare(b.code);
      if (codeCmp !== 0) return codeCmp;
      const pathCmp = a.path.localeCompare(b.path);
      if (pathCmp !== 0) return pathCmp;
      return a.detail.localeCompare(b.detail);
    }),
  );
}

export function collectPoliticalDataFieldViolations(
  value: unknown,
  path = '',
): readonly CegValidationIssue[] {
  const issues: CegValidationIssue[] = [];
  if (typeof value !== 'object' || value === null) {
    return issues;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => {
      issues.push(...collectPoliticalDataFieldViolations(entry, `${path}[${index}]`));
    });
    return issues;
  }
  for (const [key, nested] of Object.entries(value)) {
    const currentPath = path ? `${path}.${key}` : key;
    if ((CIVIC_POLITICAL_DATA_FIELD_DENYLIST as readonly string[]).includes(key)) {
      issues.push(issue('POLITICAL_DATA_FIELD', currentPath, `forbidden political data field: ${key}`));
    }
    if ((CIVIC_NATURAL_PERSON_SUBJECT_FIELD_DENYLIST as readonly string[]).includes(key)) {
      issues.push(
        issue('NATURAL_PERSON_SUBJECT_FIELD', currentPath, `field identifies a natural person: ${key}`),
      );
    }
    issues.push(...collectPoliticalDataFieldViolations(nested, currentPath));
  }
  return issues;
}

export function validateBitemporalRecord(value: unknown, path: string): readonly CegValidationIssue[] {
  if (!value || typeof value !== 'object') {
    return [];
  }
  const times = extractBitemporalTimes(value as Record<string, unknown>);
  if (!times) {
    return [];
  }
  if (!recordedAtNotBeforeKnowableAt(times)) {
    return [
      issue(
        'RECORDED_BEFORE_KNOWABLE',
        path,
        'recorded_at must not be earlier than knowable_at',
      ),
    ];
  }
  return [];
}

export function validateCegSubjectNode(node: CegSubjectNode): CegValidationResult {
  const issues: CegValidationIssue[] = [];

  if (!(ALLOWED_SUBJECT_TYPES as Set<string>).has(node.subjectType)) {
    issues.push(
      issue(
        'INVALID_SUBJECT_TYPE',
        'subjectType',
        `subject must be PUBLIC_AUTHORITY, INSTITUTION, or JURISDICTION; got ${node.subjectType}`,
      ),
    );
  }

  if ((CIVIC_FORBIDDEN_SUBJECT_TYPES as readonly string[]).includes(node.subjectType as string)) {
    issues.push(
      issue('INVALID_SUBJECT_TYPE', 'subjectType', `forbidden subject type: ${node.subjectType}`),
    );
  }

  issues.push(...validateBitemporalRecord(node, ''));
  issues.push(...collectPoliticalDataFieldViolations(node));

  if (issues.length > 0) {
    return { ok: false, issues: sortIssues(issues) };
  }
  return { ok: true };
}

export function validateCegCommitmentNode(node: CegCommitmentNode): CegValidationResult {
  const issues: CegValidationIssue[] = [...collectPoliticalDataFieldViolations(node)];

  if (node.byteSpanRefs.length === 0) {
    issues.push(
      issue('COMMITMENT_WITHOUT_BYTE_SPAN', 'byteSpanRefs', 'commitment requires at least one byte span'),
    );
  }
  for (const [index, span] of node.byteSpanRefs.entries()) {
    if (span.offset < 0n || span.length <= 0n) {
      issues.push(
        issue('INVALID_BYTE_SPAN', `byteSpanRefs[${index}]`, 'byte span offset and length must be positive integers'),
      );
    }
    if (span.snapshotId.length === 0) {
      issues.push(issue('INVALID_BYTE_SPAN', `byteSpanRefs[${index}].snapshotId`, 'snapshot id required'));
    }
    if (!/^[0-9a-f]{64}$/.test(span.contentSha256)) {
      issues.push(
        issue('INVALID_BYTE_SPAN', `byteSpanRefs[${index}].contentSha256`, 'content sha256 must be 64 hex chars'),
      );
    }
  }
  if (node.targetValueMinor < 0n) {
    issues.push(issue('INVALID_BYTE_SPAN', 'targetValueMinor', 'target value must be non-negative integer'));
  }
  if (node.scope.trim().length === 0) {
    issues.push(issue('INVALID_BYTE_SPAN', 'scope', 'scope must be non-empty'));
  }

  issues.push(...validateBitemporalRecord(node, ''));

  if (issues.length > 0) {
    return { ok: false, issues: sortIssues(issues) };
  }
  return { ok: true };
}

export function validateCegClaimNode(node: CegClaimNode): CegValidationResult {
  const issues: CegValidationIssue[] = [...collectPoliticalDataFieldViolations(node)];

  if (node.evidenceRefs.length === 0) {
    issues.push(issue('CLAIM_WITHOUT_EVIDENCE', 'evidenceRefs', 'claim requires at least one evidence reference'));
  }

  issues.push(...validateBitemporalRecord(node, ''));

  if (issues.length > 0) {
    return { ok: false, issues: sortIssues(issues) };
  }
  return { ok: true };
}

export function validateCegNode(node: CegNode): CegValidationResult {
  if (node.kind === 'SUBJECT') {
    return validateCegSubjectNode(node);
  }

  if (node.kind === 'CLAIM') {
    return validateCegClaimNode(node);
  }

  if (node.kind === 'COMMITMENT') {
    return validateCegCommitmentNode(node);
  }

  const issues: CegValidationIssue[] = [...collectPoliticalDataFieldViolations(node)];
  issues.push(...validateBitemporalRecord(node, ''));

  if (node.kind === 'EVIDENCE') {
    for (const [index, span] of node.byteSpanRefs.entries()) {
      if (span.offset < 0n || span.length <= 0n) {
        issues.push(
          issue('INVALID_BYTE_SPAN', `byteSpanRefs[${index}]`, 'byte span offset and length must be positive integers'),
        );
      }
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues: sortIssues(issues) };
  }
  return { ok: true };
}

export function validateCegEdge(edge: CegEdge): CegValidationResult {
  const issues: CegValidationIssue[] = [
    ...collectPoliticalDataFieldViolations(edge),
    ...validateBitemporalRecord(edge, ''),
  ];

  if (issues.length > 0) {
    return { ok: false, issues: sortIssues(issues) };
  }
  return { ok: true };
}

export function validationResultSignature(result: CegValidationResult): string {
  if (result.ok) {
    return 'ok';
  }
  return result.issues
    .map((entry) => `${entry.code}|${entry.path}|${entry.detail}`)
    .join('\n');
}

export function validateCegNodeDeterministic(node: CegNode): CegValidationResult {
  const first = validateCegNode(node);
  const second = validateCegNode(node);
  const firstSig = validationResultSignature(first);
  const secondSig = validationResultSignature(second);
  if (firstSig !== secondSig) {
    return {
      ok: false,
      issues: sortIssues([
        issue('INVALID_NODE_KIND', '', 'validation must be deterministic for identical input'),
      ]),
    };
  }
  return first;
}