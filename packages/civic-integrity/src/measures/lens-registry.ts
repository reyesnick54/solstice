import type { UtcInstant } from '@solstice/domain';

import { compareCodeUnits } from './fixed-public.ts';
import { decisionInForce, type BoardDecisionLog } from './board/registry.ts';
import type { CipPolicyDomain } from './board/types.ts';
import { digestLensSpec, WAVE8_FIXTURE_LENS_LENIENT, WAVE8_FIXTURE_LENS_STRICT, type LensSpec } from './lens.ts';

export type ApprovedLensEntry = Readonly<{
  readonly lensId: string;
  readonly lensVersion: string;
  readonly spec: LensSpec;
  readonly approvalDecisionId: string;
}>;

function findApproval(board: BoardDecisionLog, spec: LensSpec, asOf: UtcInstant): ApprovedLensEntry | null {
  const digest = digestLensSpec(spec);
  for (const decision of board.listEntries()) {
    if (decision.kind !== 'APPROVE_LENS_VERSION') {
      continue;
    }
    const payload = decision.payload;
    if (payload.kind !== 'APPROVE_LENS_VERSION') {
      continue;
    }
    if (payload.lensId !== spec.lensId || payload.lensVersion !== spec.lensVersion) {
      continue;
    }
    if (payload.parameterDigest !== digest) {
      continue;
    }
    if (decision.effectiveAt > asOf) {
      continue;
    }
    return Object.freeze({
      lensId: spec.lensId,
      lensVersion: spec.lensVersion,
      spec,
      approvalDecisionId: decision.decisionId,
    });
  }
  return null;
}

/** Independent approved lenses for a domain, ordered by lensId. Default lens is display-only (see displayDefaultLensId). */
export function publishableLensesFor(
  board: BoardDecisionLog,
  _domain: CipPolicyDomain,
  asOf: UtcInstant,
): readonly ApprovedLensEntry[] {
  void _domain;
  const specs = [WAVE8_FIXTURE_LENS_STRICT, WAVE8_FIXTURE_LENS_LENIENT];
  const out: ApprovedLensEntry[] = [];
  for (const spec of specs) {
    const entry = findApproval(board, spec, asOf);
    if (entry) {
      out.push(entry);
    }
  }
  return Object.freeze(out.sort((a, b) => compareCodeUnits(a.lensId, b.lensId)));
}

export function displayDefaultLensId(board: BoardDecisionLog, asOf: UtcInstant): string | null {
  const decision = decisionInForce(board, 'SET_DEFAULT_LENS', asOf);
  if (!decision || decision.payload.kind !== 'SET_DEFAULT_LENS') {
    return null;
  }
  return decision.payload.lensId;
}