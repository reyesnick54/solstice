import type { UtcInstant } from '@solstice/domain';

import type { CegRevisionMetadata, CegVersion } from './time.ts';

export type CegNodeKind =
  | 'SUBJECT'
  | 'INSTRUMENT'
  | 'COMMITMENT'
  | 'EVENT'
  | 'EVIDENCE'
  | 'CLAIM'
  | 'REBUTTAL';

/** Public institutions only (CIP I2). */
export type CegSubjectType = 'PUBLIC_AUTHORITY' | 'INSTITUTION' | 'JURISDICTION';

export type CegInstrumentKind =
  | 'CONSTITUTION'
  | 'LAW'
  | 'REGULATION'
  | 'PLAN'
  | 'TREATY'
  | 'BUDGET'
  | 'CONTRACT'
  | 'OFFICIAL_PROGRAMME';

export type CegByteSpanRef = {
  readonly offset: bigint;
  readonly length: bigint;
};

/** Byte span tied to a specific admitted snapshot artefact. */
export type CegCommitmentByteSpanRef = CegByteSpanRef & {
  readonly snapshotId: string;
  /** SHA-256 (hex) of the snapshot slice; checked on commitment registration. */
  readonly contentSha256: string;
};

export type CegPredicateRef = {
  readonly predicateId: string;
  readonly schemaVersion: string;
};

export type CegUnitRef = {
  readonly unitId: string;
  readonly dimension: string;
};

export type CegNodeBase<K extends CegNodeKind> = CegRevisionMetadata & {
  readonly nodeId: string;
  readonly kind: K;
};

export type CegSubjectNode = CegNodeBase<'SUBJECT'> & {
  readonly subjectType: CegSubjectType;
  readonly institutionRef: string;
  readonly displayLabel: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type CegInstrumentNode = CegNodeBase<'INSTRUMENT'> & {
  readonly instrumentKind: CegInstrumentKind;
  readonly instrumentRef: string;
  readonly title: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type CegCommitmentNode = CegNodeBase<'COMMITMENT'> & {
  readonly commitmentRef: string;
  readonly subjectNodeId: string;
  readonly instrumentNodeId: string;
  readonly predicate: CegPredicateRef;
  readonly unit: CegUnitRef;
  /** Integer target quantity in the commitment unit (never floating-point). */
  readonly targetValueMinor: bigint;
  readonly deadline: UtcInstant;
  readonly scope: string;
  readonly byteSpanRefs: readonly CegCommitmentByteSpanRef[];
  readonly description: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type CegEventNode = CegNodeBase<'EVENT'> & {
  /** Versioned conduct catalogue id (e.g. `cip.conduct.event_kind.v1`). */
  readonly eventKindCatalogueVersion: string;
  readonly eventKind: string;
  readonly eventRef: string;
  readonly summary: string;
  /** CEG SUBJECT node id for the acting institution (I2). */
  readonly subjectNodeId: string;
  /** When the conduct occurred in the world (UTC). */
  readonly eventTime: UtcInstant;
  readonly snapshotDigest: string;
  readonly byteSpanRefs: readonly CegByteSpanRef[];
};

export type CegEvidenceNode = CegNodeBase<'EVIDENCE'> & {
  readonly snapshotDigest: string;
  readonly sourceId: string;
  readonly licenceId: string;
  readonly byteSpanRefs: readonly CegByteSpanRef[];
};

export type CegClaimNode = CegNodeBase<'CLAIM'> & {
  readonly claimRef: string;
  readonly statement: string;
  /** At least one evidence node id required at validation time. */
  readonly evidenceRefs: readonly string[];
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type CegRebuttalNode = CegNodeBase<'REBUTTAL'> & {
  readonly rebuttalRef: string;
  readonly claimRef: string;
  readonly body: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type CegNode =
  | CegSubjectNode
  | CegInstrumentNode
  | CegCommitmentNode
  | CegEventNode
  | CegEvidenceNode
  | CegClaimNode
  | CegRebuttalNode;

export type CegNodeStore = {
  readonly nodes: ReadonlyMap<string, CegNode>;
};

export function createCegNodeStore(nodes: readonly CegNode[] = []): CegNodeStore {
  const map = new Map<string, CegNode>();
  for (const node of nodes) {
    map.set(node.nodeId, node);
  }
  return Object.freeze({ nodes: map });
}

/**
 * Append-only revision: preserves the prior node in the store and records a successor version.
 */
export function supersedeCegNode(
  store: CegNodeStore,
  prior: CegNode,
  revision: Omit<CegNode, 'version' | 'supersedes'> & { readonly version?: CegVersion },
): { readonly store: CegNodeStore; readonly prior: CegNode; readonly successor: CegNode } {
  const requested = revision.version;
  const version =
    requested !== undefined && requested > prior.version ? requested : prior.version + 1n;
  const successor = Object.freeze({
    ...revision,
    version,
    supersedes: prior.nodeId,
  }) as CegNode;

  const nextNodes = new Map(store.nodes);
  nextNodes.set(prior.nodeId, prior);
  nextNodes.set(successor.nodeId, successor);
  return Object.freeze({
    store: createCegNodeStore([...nextNodes.values()]),
    prior,
    successor,
  });
}