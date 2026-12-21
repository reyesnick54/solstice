import type { UtcInstant } from '@solstice/domain';

import type { CegEdge } from './edges.ts';
import type { CegNode } from './nodes.ts';
import type { CegGraphSnapshot } from './query.ts';

export type CegStoreAppendResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: 'DUPLICATE_ID' | 'VALIDATION_FAILED' | 'NON_CANONICAL_INSTANT' };

export type CegStorePort = {
  readonly appendNode: (node: CegNode) => CegStoreAppendResult | Promise<CegStoreAppendResult>;
  readonly appendEdge: (edge: CegEdge) => CegStoreAppendResult | Promise<CegStoreAppendResult>;
  readonly listNodes: () => readonly CegNode[] | Promise<readonly CegNode[]>;
  readonly listEdges: () => readonly CegEdge[] | Promise<readonly CegEdge[]>;
  readonly asKnown: (at: UtcInstant) => CegGraphSnapshot | Promise<CegGraphSnapshot>;
  readonly asPublished: (at: UtcInstant) => CegGraphSnapshot | Promise<CegGraphSnapshot>;
  readonly validAt: (at: UtcInstant) => CegGraphSnapshot | Promise<CegGraphSnapshot>;
};