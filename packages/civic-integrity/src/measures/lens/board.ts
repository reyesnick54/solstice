import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../../codec/hash.ts';
import type { CivicPolicyDomainId } from '../domains.ts';
import { CIP_FIXTURE_POLICY_DOMAIN_IDS } from '../domains.ts';
import type { EvidenceWeightTable } from '../evidence-weights.ts';
import type { ApprovedLensSpec, LensParameters } from './types.ts';

export type LensBoardDecisionKind =
  | 'APPROVE_LENS'
  | 'APPROVE_EVIDENCE_WEIGHTS'
  | 'SET_DEFAULT_LENS';

export type LensBoardDecision = Readonly<{
  readonly decisionRef: string;
  readonly kind: LensBoardDecisionKind;
  readonly lensId: string | null;
  readonly lensVersion: string | null;
  readonly policyDomainId: CivicPolicyDomainId | 'ALL_DOMAINS';
  readonly payloadDigest: string;
  readonly approvers: readonly string[];
  readonly recordedAt: UtcInstant;
}>;

export type LensRegistrySnapshot = Readonly<{
  readonly decisions: readonly LensBoardDecision[];
  readonly lensesByDomain: ReadonlyMap<CivicPolicyDomainId, readonly ApprovedLensSpec[]>;
  readonly defaultDisplayLensIdByDomain: ReadonlyMap<CivicPolicyDomainId, string>;
}>;

const LENS_BOARD_DECISION_DOMAIN = 'sunrey/civic/lens_board_decision/v1' as const;

function digestPayload(payload: Record<string, unknown>): string {
  return civicRecordDigest(LENS_BOARD_DECISION_DOMAIN, payload);
}

export function buildLensRegistryFromDecisions(
  decisions: readonly LensBoardDecision[],
  lensSpecs: readonly ApprovedLensSpec[],
): LensRegistrySnapshot {
  const lensesByDomain = new Map<CivicPolicyDomainId, readonly ApprovedLensSpec[]>();
  const defaultDisplayLensIdByDomain = new Map<CivicPolicyDomainId, string>();
  const approvedPairs = new Set<string>();

  for (const decision of decisions) {
    if (decision.kind === 'APPROVE_LENS' && decision.lensId) {
      const domains =
        decision.policyDomainId === 'ALL_DOMAINS'
          ? CIP_FIXTURE_POLICY_DOMAIN_IDS
          : [decision.policyDomainId];
      for (const domainId of domains) {
        approvedPairs.add(`${domainId}\0${decision.lensId}`);
      }
    }
    if (decision.kind === 'SET_DEFAULT_LENS' && decision.lensId) {
      const domains =
        decision.policyDomainId === 'ALL_DOMAINS'
          ? CIP_FIXTURE_POLICY_DOMAIN_IDS
          : [decision.policyDomainId];
      for (const domainId of domains) {
        defaultDisplayLensIdByDomain.set(domainId, decision.lensId);
      }
    }
  }

  for (const spec of lensSpecs) {
    for (const domainId of CIP_FIXTURE_POLICY_DOMAIN_IDS) {
      if (!approvedPairs.has(`${domainId}\0${spec.lensId}`)) {
        continue;
      }
      const bucket = [...(lensesByDomain.get(domainId) ?? []), spec];
      lensesByDomain.set(domainId, bucket);
    }
  }

  for (const [domainId, bucket] of lensesByDomain.entries()) {
    lensesByDomain.set(
      domainId,
      Object.freeze(
        [...bucket].sort((left, right) => (left.lensId < right.lensId ? -1 : left.lensId > right.lensId ? 1 : 0)),
      ),
    );
  }

  return Object.freeze({
    decisions: Object.freeze([...decisions]),
    lensesByDomain,
    defaultDisplayLensIdByDomain,
  });
}

export function publishableLensesFor(
  registry: LensRegistrySnapshot,
  policyDomainId: CivicPolicyDomainId,
): readonly ApprovedLensSpec[] {
  return registry.lensesByDomain.get(policyDomainId) ?? Object.freeze([]);
}

export function displayDefaultLensId(
  registry: LensRegistrySnapshot,
  policyDomainId: CivicPolicyDomainId,
): string | null {
  return registry.defaultDisplayLensIdByDomain.get(policyDomainId) ?? null;
}

export function lensBoardDecisionDigest(input: {
  readonly kind: LensBoardDecisionKind;
  readonly lensId: string | null;
  readonly lensVersion: string | null;
  readonly policyDomainId: CivicPolicyDomainId | 'ALL_DOMAINS';
  readonly parameters?: LensParameters;
  readonly evidenceWeights?: EvidenceWeightTable;
}): string {
  return digestPayload({
    kind: input.kind,
    lensId: input.lensId,
    lensVersion: input.lensVersion,
    policyDomainId: input.policyDomainId,
    parameters: input.parameters ?? null,
    evidenceWeights: input.evidenceWeights ?? null,
  });
}