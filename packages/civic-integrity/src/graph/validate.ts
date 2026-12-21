import {
  CIVIC_EVALUATION_FIELD_DENYLIST,
  CIVIC_FORBIDDEN_SUBJECT_TYPES,
  CIVIC_NATURAL_PERSON_SUBJECT_FIELD_DENYLIST,
  CIVIC_POLITICAL_DATA_FIELD_DENYLIST,
} from './denylist.ts';
import type { CegEdge, CegLinkJustification } from './edges.ts';
import type {
  CegByteSpanRef,
  CegClaimNode,
  CegCommitmentNode,
  CegEventNode,
  CegNode,
  CegSubjectNode,
} from './nodes.ts';
import { extractBitemporalTimes, recordedAtNotBeforeKnowableAt } from './time.ts';

export type CegValidationCode =
  | 'INVALID_SUBJECT_TYPE'
  | 'NATURAL_PERSON_SUBJECT_FIELD'
  | 'RECORDED_BEFORE_KNOWABLE'
  | 'CLAIM_WITHOUT_EVIDENCE'
  | 'COMMITMENT_WITHOUT_BYTE_SPAN'
  | 'POLITICAL_DATA_FIELD'
  | 'EVALUATION_FIELD'
  | 'INVALID_BYTE_SPAN'
  | 'SPAN_EXCEEDS_SNAPSHOT'
  | 'INVALID_EDGE_ENDPOINT'
  | 'MISSING_JUSTIFICATION'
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

export function collectEvaluationFieldViolations(
  value: unknown,
  path = '',
): readonly CegValidationIssue[] {
  const issues: CegValidationIssue[] = [];
  if (typeof value !== 'object' || value === null) {
    return issues;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => {
      issues.push(...collectEvaluationFieldViolations(entry, `${path}[${index}]`));
    });
    return issues;
  }
  for (const [key, nested] of Object.entries(value)) {
    const currentPath = path ? `${path}.${key}` : key;
    if ((CIVIC_EVALUATION_FIELD_DENYLIST as readonly string[]).includes(key)) {
      issues.push(issue('EVALUATION_FIELD', currentPath, `forbidden evaluation field: ${key}`));
    }
    issues.push(...collectEvaluationFieldViolations(nested, currentPath));
  }
  return issues;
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

export function collectCegFieldPolicyViolations(
  value: unknown,
  path = '',
): readonly CegValidationIssue[] {
  return [
    ...collectPoliticalDataFieldViolations(value, path),
    ...collectEvaluationFieldViolations(value, path),
  ];
}

export function validateByteSpansAgainstSnapshot(
  snapshotDigest: string,
  spans: readonly CegByteSpanRef[],
  pathPrefix: string,
  snapshotByteLengths: ReadonlyMap<string, bigint> | undefined,
): readonly CegValidationIssue[] {
  const issues: CegValidationIssue[] = [];
  for (const [index, span] of spans.entries()) {
    const path = `${pathPrefix}[${index}]`;
    if (span.offset < 0n || span.length <= 0n) {
      issues.push(
        issue('INVALID_BYTE_SPAN', path, 'byte span offset must be non-negative and length must be positive'),
      );
      continue;
    }
    if (!snapshotByteLengths) {
      continue;
    }
    const limit = snapshotByteLengths.get(snapshotDigest);
    if (limit === undefined) {
      issues.push(
        issue('SPAN_EXCEEDS_SNAPSHOT', path, `unknown snapshot digest ${snapshotDigest} for span check`),
      );
      continue;
    }
    if (span.offset + span.length > limit) {
      issues.push(
        issue(
          'SPAN_EXCEEDS_SNAPSHOT',
          path,
          `byte span end ${span.offset + span.length} exceeds snapshot length ${limit}`,
        ),
      );
    }
  }
  return issues;
}

function validateLinkJustification(
  justification: CegLinkJustification | undefined,
  path: string,
  snapshotByteLengths: ReadonlyMap<string, bigint> | undefined,
): readonly CegValidationIssue[] {
  if (!justification) {
    return [issue('MISSING_JUSTIFICATION', path, 'link requires byte-span justification')];
  }
  return [
    ...validateByteSpansAgainstSnapshot(
      justification.snapshotDigest,
      justification.byteSpanRefs,
      `${path}.byteSpanRefs`,
      snapshotByteLengths,
    ),
  ];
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
  issues.push(...collectCegFieldPolicyViolations(node));

  if (issues.length > 0) {
    return { ok: false, issues: sortIssues(issues) };
  }
  return { ok: true };
}

export function validateCegCommitmentNode(node: CegCommitmentNode): CegValidationResult {
  const issues: CegValidationIssue[] = [...collectCegFieldPolicyViolations(node)];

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

export function validateCegEventNode(
  node: CegEventNode,
  snapshotByteLengths?: ReadonlyMap<string, bigint>,
): CegValidationResult {
  const issues: CegValidationIssue[] = [...collectCegFieldPolicyViolations(node)];
  issues.push(...validateBitemporalRecord(node, ''));
  issues.push(
    ...validateByteSpansAgainstSnapshot(
      node.snapshotDigest,
      node.byteSpanRefs,
      'byteSpanRefs',
      snapshotByteLengths,
    ),
  );
  if (node.byteSpanRefs.length === 0) {
    issues.push(issue('INVALID_BYTE_SPAN', 'byteSpanRefs', 'conduct event requires at least one byte span'));
  }
  if (issues.length > 0) {
    return { ok: false, issues: sortIssues(issues) };
  }
  return { ok: true };
}

export function validateCegClaimNode(node: CegClaimNode): CegValidationResult {
  const issues: CegValidationIssue[] = [...collectCegFieldPolicyViolations(node)];

  if (node.evidenceRefs.length === 0) {
    issues.push(issue('CLAIM_WITHOUT_EVIDENCE', 'evidenceRefs', 'claim requires at least one evidence reference'));
  }

  issues.push(...validateBitemporalRecord(node, ''));

  if (issues.length > 0) {
    return { ok: false, issues: sortIssues(issues) };
  }
  return { ok: true };
}

export type CegGraphEndpointContext = {
  readonly snapshotByteLengths?: ReadonlyMap<string, bigint>;
  readonly nodeKindById?: ReadonlyMap<string, CegNode['kind']>;
};

export function validateCegNode(
  node: CegNode,
  context: CegGraphEndpointContext = {},
): CegValidationResult {
  if (node.kind === 'SUBJECT') {
    return validateCegSubjectNode(node);
  }

  if (node.kind === 'CLAIM') {
    return validateCegClaimNode(node);
  }

  if (node.kind === 'EVENT') {
    return validateCegEventNode(node, context.snapshotByteLengths);
  }

  if (node.kind === 'COMMITMENT') {
    return validateCegCommitmentNode(node);
  }

  const issues: CegValidationIssue[] = [...collectCegFieldPolicyViolations(node)];
  issues.push(...validateBitemporalRecord(node, ''));

  if (node.kind === 'EVIDENCE') {
    issues.push(
      ...validateByteSpansAgainstSnapshot(
        node.snapshotDigest,
        node.byteSpanRefs,
        'byteSpanRefs',
        context.snapshotByteLengths,
      ),
    );
  }

  if (issues.length > 0) {
    return { ok: false, issues: sortIssues(issues) };
  }
  return { ok: true };
}

export function validateCegEdge(
  edge: CegEdge,
  context: CegGraphEndpointContext = {},
): CegValidationResult {
  const issues: CegValidationIssue[] = [
    ...collectCegFieldPolicyViolations(edge),
    ...validateBitemporalRecord(edge, ''),
  ];

  if (edge.kind === 'EVIDENCES' || edge.kind === 'CONCERNS') {
    if (!edge.curatorId || edge.curatorId.length === 0) {
      issues.push(issue('MISSING_JUSTIFICATION', 'curatorId', 'link requires registered curator'));
    }
    issues.push(
      ...validateLinkJustification(edge.justification, 'justification', context.snapshotByteLengths),
    );
    const kinds = context.nodeKindById;
    if (kinds) {
      const fromKind = kinds.get(edge.fromNodeId);
      const toKind = kinds.get(edge.toNodeId);
      if (edge.kind === 'EVIDENCES') {
        if (fromKind !== 'EVIDENCE' || (toKind !== 'EVENT' && toKind !== 'CLAIM')) {
          issues.push(
            issue(
              'INVALID_EDGE_ENDPOINT',
              'fromNodeId',
              'EVIDENCES must run Evidence -> Event or Claim',
            ),
          );
        }
      }
      if (edge.kind === 'CONCERNS') {
        const ok =
          (fromKind === 'EVENT' && toKind === 'COMMITMENT') ||
          (fromKind === 'CLAIM' && (toKind === 'COMMITMENT' || toKind === 'EVENT'));
        if (!ok) {
          issues.push(
            issue(
              'INVALID_EDGE_ENDPOINT',
              'fromNodeId',
              'CONCERNS must run Event -> Commitment or Claim -> Commitment or Event',
            ),
          );
        }
      }
    }
  }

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