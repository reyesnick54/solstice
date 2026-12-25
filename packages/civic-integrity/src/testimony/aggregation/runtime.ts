import { openTestimonyPlaintextAtPartner } from '../envelope.ts';
import { TESTIMONY_VAULT_SIMULATION_ONLY } from '../flags.ts';
import { parseTestimonyCellPayload } from '../plaintext/cell-payload.ts';
import type { SimulationTestimonyOpenRecord } from '../simulation/records.ts';
import type { TestimonyCustodianSet } from '../custody/custodian-set.ts';
import { evaluateTestimonyCustodianPolicy } from './custodian-policy.ts';
import type { TestimonyAggregationRequest } from './request.ts';

export type AggregateCountVector = Readonly<{
  readonly categoryCodes: readonly string[];
  readonly counts: readonly number[];
  readonly totalMatched: number;
}>;

export type TestimonyAggregationRefusal =
  | 'VAULT_DISABLED'
  | 'BOARD_DECISION_MISMATCH'
  | 'MONTH_BUCKET_MISMATCH'
  | 'REGION_MISMATCH'
  | 'CELL_SIZE_POLICY'
  | 'CUSTODIAN_POLICY';

export type TestimonyAggregationResult =
  | { readonly ok: true; readonly vector: AggregateCountVector }
  | { readonly ok: false; readonly reason: TestimonyAggregationRefusal; readonly detail?: string };

export function runTestimonyAggregation(input: {
  readonly simulation: boolean;
  readonly request: TestimonyAggregationRequest;
  readonly records: readonly SimulationTestimonyOpenRecord[];
  readonly custodianSet: TestimonyCustodianSet;
  readonly expectedCustodianSetId: string;
  readonly requiredJurisdictions: readonly string[];
  readonly sharesPresent: number;
}): TestimonyAggregationResult {
  const { query, boardDecision } = input.request;
  if (!input.simulation && TESTIMONY_VAULT_SIMULATION_ONLY) {
    return { ok: false, reason: 'VAULT_DISABLED' };
  }
  if (query.boardDecisionId !== boardDecision.decisionId) {
    return { ok: false, reason: 'BOARD_DECISION_MISMATCH' };
  }
  const policy = evaluateTestimonyCustodianPolicy({
    custodianSet: input.custodianSet,
    expectedCustodianSetId: input.expectedCustodianSetId,
    requiredJurisdictions: input.requiredJurisdictions,
    sharesPresent: input.sharesPresent,
  });
  if (!policy.ok) {
    return { ok: false, reason: 'CUSTODIAN_POLICY', detail: policy.reason };
  }

  const counts = new Map<string, number>();
  for (const code of query.categoryCodes) {
    counts.set(code, 0);
  }
  let matched = 0;
  for (const record of input.records) {
    const opened = openTestimonyPlaintextAtPartner(
      record.bundle.partnerEnvelope,
      record.dataKey,
      record.commitmentKey,
    );
    if (!opened.ok) {
      return { ok: false, reason: 'CUSTODIAN_POLICY', detail: 'DECRYPT_FAILED' };
    }
    const cell = parseTestimonyCellPayload(opened.value);
    if (cell.monthBucket !== query.monthBucket) {
      return { ok: false, reason: 'MONTH_BUCKET_MISMATCH' };
    }
    if (query.regionIso3166_2 !== null && cell.regionIso3166_2 !== query.regionIso3166_2) {
      continue;
    }
    if (!counts.has(cell.categoryCode)) {
      continue;
    }
    matched += 1;
    counts.set(cell.categoryCode, (counts.get(cell.categoryCode) ?? 0) + 1);
  }

  const vector: AggregateCountVector = Object.freeze({
    categoryCodes: Object.freeze([...query.categoryCodes]),
    counts: Object.freeze(query.categoryCodes.map((c) => counts.get(c) ?? 0)),
    totalMatched: matched,
  });

  for (const count of vector.counts) {
    if (count > 0 && count < query.minimumCellCount) {
      return { ok: false, reason: 'CELL_SIZE_POLICY' };
    }
  }

  return { ok: true, vector };
}