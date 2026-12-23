import type { UtcInstant } from '@solstice/domain';

import { compareUtcInstant } from '../../graph/time.ts';
import {
  type ApproveEvidenceWeightsPayloadV1,
  type BoardDecisionKind,
  type BoardDecisionV1,
  buildBoardDecisionV1,
} from './decisions.ts';
import type { LensSpecV1 } from '../lens/spec.ts';
import { compareLensSpecs, lensSpecKey } from '../lens/spec.ts';

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function effectiveAtOrBefore(decision: BoardDecisionV1, asOf: UtcInstant): boolean {
  return compareUtcInstant(decision.effectiveAt, asOf) <= 0;
}

type BoardDecisionAppendInput =
  | Omit<Extract<BoardDecisionV1, { kind: 'APPROVE_LENS_VERSION' }>, 'digest' | 'schema' | 'prevDecisionDigest'>
  | Omit<Extract<BoardDecisionV1, { kind: 'APPROVE_EVIDENCE_WEIGHTS' }>, 'digest' | 'schema' | 'prevDecisionDigest'>;

/** Append-only measure board log (Lens Plurality Protocol governance). */
export class MeasureBoardLog {
  private readonly decisions: BoardDecisionV1[] = [];

  append(input: BoardDecisionAppendInput): BoardDecisionV1 {
    const prevDecisionDigest =
      this.decisions.length === 0 ? '0'.repeat(64) : this.decisions[this.decisions.length - 1]!.digest;
    const decision =
      input.kind === 'APPROVE_LENS_VERSION'
        ? buildBoardDecisionV1({ ...input, prevDecisionDigest })
        : buildBoardDecisionV1({ ...input, prevDecisionDigest });
    if (
      this.decisions.some(
        (row) => row.decisionId === decision.decisionId || row.digest === decision.digest,
      )
    ) {
      throw new Error('duplicate board decision');
    }
    this.decisions.push(decision);
    return decision;
  }

  entries(): readonly BoardDecisionV1[] {
    return Object.freeze([...this.decisions]);
  }

  decisionsInForce(asOf: UtcInstant, kind?: BoardDecisionKind): readonly BoardDecisionV1[] {
    return Object.freeze(
      this.decisions.filter(
        (row) => effectiveAtOrBefore(row, asOf) && (kind === undefined || row.kind === kind),
      ),
    );
  }

  resolveEvidenceWeights(asOf: UtcInstant): ApproveEvidenceWeightsPayloadV1 | undefined {
    const candidates = this.decisionsInForce(asOf, 'APPROVE_EVIDENCE_WEIGHTS').filter(
      (row): row is Extract<BoardDecisionV1, { kind: 'APPROVE_EVIDENCE_WEIGHTS' }> =>
        row.kind === 'APPROVE_EVIDENCE_WEIGHTS',
    );
    if (candidates.length === 0) {
      return undefined;
    }
    const latest = candidates.reduce((best, next) =>
      compareUtcInstant(next.effectiveAt, best.effectiveAt) > 0 ? next : best,
    );
    return latest.payload;
  }

  /** Latest approved lens spec per lensId as of `asOf` (plurality: many lensIds coexist). */
  approvedLensSpecsAsOf(asOf: UtcInstant): readonly LensSpecV1[] {
    const byLens = new Map<string, LensSpecV1>();
    const ordered = [...this.decisionsInForce(asOf, 'APPROVE_LENS_VERSION')].sort((a, b) =>
      compareUtcInstant(a.effectiveAt, b.effectiveAt),
    );
    for (const row of ordered) {
      if (row.kind !== 'APPROVE_LENS_VERSION') {
        continue;
      }
      const spec = row.payload.lensSpec;
      byLens.set(spec.lensId, spec);
    }
    const specs = [...byLens.values()].sort(compareLensSpecs);
    return Object.freeze(specs);
  }

  lensSpecAsOf(lensId: string, lensVersion: string, asOf: UtcInstant): LensSpecV1 | undefined {
    const key = lensSpecKey({ lensId, lensVersion });
    for (const row of [...this.decisionsInForce(asOf, 'APPROVE_LENS_VERSION')].sort((a, b) =>
      compareUtcInstant(b.effectiveAt, a.effectiveAt),
    )) {
      if (row.kind !== 'APPROVE_LENS_VERSION') {
        continue;
      }
      const spec = row.payload.lensSpec;
      if (lensSpecKey(spec) === key) {
        return spec;
      }
    }
    return undefined;
  }

  /** Lenses sharing a policy domain at `asOf`, sorted by lensId only (I4: no quality ordering). */
  lensesForPolicyDomainAsOf(policyDomainId: string, asOf: UtcInstant): readonly LensSpecV1[] {
    return Object.freeze(
      this.approvedLensSpecsAsOf(asOf).filter((spec) => spec.policyDomainId === policyDomainId),
    );
  }
}