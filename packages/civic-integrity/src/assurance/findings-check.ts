import {
  FINDINGS_SCHEMA,
  SKYREY_ACTIVATION_STATES,
  SKYREY_FINDING_DISPOSITIONS,
  SKYREY_FINDING_SEVERITIES,
  type SkyreyActivationState,
  type SkyreyFinding,
  type SkyreyFindingsDocument,
} from './findings-types.ts';

export type FindingsValidationIssue = {
  readonly code: string;
  readonly path: string;
  readonly message: string;
};

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pushStringArrayIssues(
  issues: FindingsValidationIssue[],
  path: string,
  value: unknown,
  label: string,
): readonly string[] | null {
  if (!Array.isArray(value) || value.some((row) => typeof row !== 'string')) {
    issues.push({ code: 'INVALID_FIELD', path, message: `${label} must be a string array` });
    return null;
  }
  return value as readonly string[];
}

export function validateFindingRules(finding: SkyreyFinding, pathPrefix = 'findings'): FindingsValidationIssue[] {
  const path = `${pathPrefix}.${finding.id}`;
  const issues: FindingsValidationIssue[] = [];

  if (finding.disposition === 'FIXED') {
    if (!finding.regressionTestName?.trim()) {
      issues.push({
        code: 'FIXED_REQUIRES_REGRESSION',
        path: `${path}.regressionTestName`,
        message: 'FIXED findings must name a regression test in the repository',
      });
    }
  }

  if (finding.disposition === 'ACCEPTED_RISK') {
    if (!finding.riskAcceptance) {
      issues.push({
        code: 'ACCEPTED_RISK_REQUIRES_RECORD',
        path: `${path}.riskAcceptance`,
        message: 'ACCEPTED_RISK requires approval, expiry, and rationale',
      });
      return issues;
    }
    const { approvers, approvalReference, expiryUtc } = finding.riskAcceptance;
    if (!approvalReference.trim()) {
      issues.push({
        code: 'MISSING_APPROVAL',
        path: `${path}.riskAcceptance.approvalReference`,
        message: 'approvalReference is required',
      });
    }
    if (!ISO_INSTANT.test(expiryUtc)) {
      issues.push({
        code: 'MISSING_EXPIRY',
        path: `${path}.riskAcceptance.expiryUtc`,
        message: 'expiryUtc must be a UTC instant',
      });
    }
    if (finding.severity === 'CRITICAL' || finding.severity === 'HIGH') {
      if (approvers.length < 2) {
        issues.push({
          code: 'HIGH_RISK_NEEDS_TWO_APPROVERS',
          path: `${path}.riskAcceptance.approvers`,
          message: 'CRITICAL and HIGH ACCEPTED_RISK findings require two distinct approvers',
        });
      }
    }
  }

  return issues;
}

function parseFinding(raw: unknown, index: number, issues: FindingsValidationIssue[]): SkyreyFinding | null {
  const path = `findings[${index}]`;
  if (!isRecord(raw)) {
    issues.push({ code: 'INVALID_FINDING', path, message: 'finding must be an object' });
    return null;
  }
  const id = typeof raw.id === 'string' ? raw.id : '';
  const title = typeof raw.title === 'string' ? raw.title : '';
  const area = typeof raw.area === 'string' ? raw.area : '';
  const severity = raw.severity;
  const disposition = raw.disposition;
  const summary = typeof raw.summary === 'string' ? raw.summary : '';
  if (!id) issues.push({ code: 'MISSING_ID', path: `${path}.id`, message: 'id is required' });
  if (!title) issues.push({ code: 'MISSING_TITLE', path: `${path}.title`, message: 'title is required' });
  if (!area) issues.push({ code: 'MISSING_AREA', path: `${path}.area`, message: 'area is required' });
  if (!summary) issues.push({ code: 'MISSING_SUMMARY', path: `${path}.summary`, message: 'summary is required' });
  if (!SKYREY_FINDING_SEVERITIES.includes(severity as never)) {
    issues.push({ code: 'INVALID_SEVERITY', path: `${path}.severity`, message: 'unknown severity' });
  }
  if (!SKYREY_FINDING_DISPOSITIONS.includes(disposition as never)) {
    issues.push({ code: 'INVALID_DISPOSITION', path: `${path}.disposition`, message: 'unknown disposition' });
  }

  const evidenceRefs =
    raw.evidenceRefs === undefined
      ? undefined
      : pushStringArrayIssues(issues, `${path}.evidenceRefs`, raw.evidenceRefs, 'evidenceRefs');
  let regressionTestName: string | undefined;
  if (raw.regressionTestName !== undefined) {
    if (typeof raw.regressionTestName === 'string') {
      regressionTestName = raw.regressionTestName;
    } else {
      issues.push({
        code: 'INVALID_REGRESSION_TEST',
        path: `${path}.regressionTestName`,
        message: 'regressionTestName must be a string',
      });
    }
  }

  let riskAcceptance: SkyreyFinding['riskAcceptance'];
  if (raw.riskAcceptance !== undefined) {
    if (!isRecord(raw.riskAcceptance)) {
      issues.push({ code: 'INVALID_RISK_ACCEPTANCE', path: `${path}.riskAcceptance`, message: 'must be an object' });
    } else {
      const approvalReference =
        typeof raw.riskAcceptance.approvalReference === 'string' ? raw.riskAcceptance.approvalReference : '';
      const expiryUtc = typeof raw.riskAcceptance.expiryUtc === 'string' ? raw.riskAcceptance.expiryUtc : '';
      const rationale = typeof raw.riskAcceptance.rationale === 'string' ? raw.riskAcceptance.rationale : '';
      const approvers = pushStringArrayIssues(
        issues,
        `${path}.riskAcceptance.approvers`,
        raw.riskAcceptance.approvers,
        'approvers',
      );
      if (!approvalReference) {
        issues.push({
          code: 'MISSING_APPROVAL',
          path: `${path}.riskAcceptance.approvalReference`,
          message: 'approvalReference is required',
        });
      }
      if (!expiryUtc || !ISO_INSTANT.test(expiryUtc)) {
        issues.push({
          code: 'MISSING_EXPIRY',
          path: `${path}.riskAcceptance.expiryUtc`,
          message: 'expiryUtc must be a UTC instant',
        });
      }
      if (!rationale) {
        issues.push({
          code: 'MISSING_RATIONALE',
          path: `${path}.riskAcceptance.rationale`,
          message: 'rationale is required',
        });
      }
      if (approvers) {
        riskAcceptance = Object.freeze({
          approvalReference,
          expiryUtc,
          rationale,
          approvers: Object.freeze([...new Set(approvers)].sort((a, b) => a.localeCompare(b, 'en'))),
        });
      }
    }
  }

  const finding: SkyreyFinding = Object.freeze({
    id,
    title,
    area,
    severity: severity as SkyreyFinding['severity'],
    disposition: disposition as SkyreyFinding['disposition'],
    summary,
    ...(evidenceRefs ? { evidenceRefs: Object.freeze([...evidenceRefs]) } : {}),
    ...(regressionTestName ? { regressionTestName } : {}),
    ...(riskAcceptance ? { riskAcceptance } : {}),
  });

  issues.push(...validateFindingRules(finding));
  return finding;
}

export function parseSkyreyFindingsDocument(raw: unknown): {
  readonly document: SkyreyFindingsDocument | null;
  readonly issues: readonly FindingsValidationIssue[];
} {
  const issues: FindingsValidationIssue[] = [];
  if (!isRecord(raw)) {
    return {
      document: null,
      issues: Object.freeze([{ code: 'INVALID_ROOT', path: '$', message: 'document must be an object' }]),
    };
  }
  if (raw.schema !== FINDINGS_SCHEMA) {
    issues.push({ code: 'INVALID_SCHEMA', path: 'schema', message: `expected ${FINDINGS_SCHEMA}` });
  }
  const packId = typeof raw.packId === 'string' ? raw.packId : '';
  if (!packId) issues.push({ code: 'MISSING_PACK_ID', path: 'packId', message: 'packId is required' });
  if (raw.legalReviewState !== 'RESEARCH_REQUIRED') {
    issues.push({
      code: 'LEGAL_REVIEW',
      path: 'legalReviewState',
      message: 'legalReviewState must remain RESEARCH_REQUIRED',
    });
  }
  const activationState = raw.activationState;
  if (!SKYREY_ACTIVATION_STATES.includes(activationState as never)) {
    issues.push({ code: 'INVALID_ACTIVATION_STATE', path: 'activationState', message: 'unknown activation state' });
  }
  const updatedAtUtc = typeof raw.updatedAtUtc === 'string' ? raw.updatedAtUtc : '';
  if (!ISO_INSTANT.test(updatedAtUtc)) {
    issues.push({ code: 'INVALID_UPDATED_AT', path: 'updatedAtUtc', message: 'updatedAtUtc must be a UTC instant' });
  }
  if (!Array.isArray(raw.findings)) {
    issues.push({ code: 'INVALID_FINDINGS', path: 'findings', message: 'findings must be an array' });
    return { document: null, issues: Object.freeze(issues) };
  }

  const findings: SkyreyFinding[] = [];
  const seen = new Set<string>();
  raw.findings.forEach((row, index) => {
    const finding = parseFinding(row, index, issues);
    if (!finding) return;
    if (seen.has(finding.id)) {
      issues.push({
        code: 'DUPLICATE_FINDING_ID',
        path: `findings[${index}].id`,
        message: `duplicate finding id ${finding.id}`,
      });
      return;
    }
    seen.add(finding.id);
    findings.push(finding);
  });

  if (issues.length > 0) {
    return { document: null, issues: Object.freeze(issues) };
  }

  const document: SkyreyFindingsDocument = Object.freeze({
    schema: FINDINGS_SCHEMA,
    packId,
    legalReviewState: 'RESEARCH_REQUIRED',
    activationState: activationState as SkyreyActivationState,
    updatedAtUtc,
    findings: Object.freeze(findings.sort((a, b) => a.id.localeCompare(b.id, 'en'))),
  });

  const postIssues = validateSkyreyFindingsDocument(document);
  if (postIssues.length > 0) {
    return { document: null, issues: postIssues };
  }
  return { document, issues: Object.freeze([]) };
}

export function assertActivationTransition(document: SkyreyFindingsDocument): void {
  if (document.activationState !== 'EVIDENCE_ASSEMBLED') {
    return;
  }
  const blockers = document.findings.filter(
    (row) => row.disposition === 'OPEN' && (row.severity === 'CRITICAL' || row.severity === 'HIGH'),
  );
  if (blockers.length > 0) {
    const ids = blockers.map((row) => row.id).join(', ');
    throw new Error(`EVIDENCE_ASSEMBLED blocked: OPEN CRITICAL/HIGH findings remain (${ids})`);
  }
}

export function validateSkyreyFindingsDocument(document: SkyreyFindingsDocument): readonly FindingsValidationIssue[] {
  const issues: FindingsValidationIssue[] = [];
  for (const finding of document.findings) {
    issues.push(...validateFindingRules(finding));
  }
  try {
    assertActivationTransition(document);
  } catch (error) {
    issues.push({
      code: 'ACTIVATION_BLOCKED',
      path: 'activationState',
      message: error instanceof Error ? error.message : String(error),
    });
  }
  return Object.freeze(issues);
}
