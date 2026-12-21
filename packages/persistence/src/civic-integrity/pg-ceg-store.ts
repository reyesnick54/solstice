import type { Pool } from 'pg';

import type { UtcInstant } from '@solstice/domain';
import {
  asKnown,
  asPublished,
  cegEntityCanonicalJson,
  normalizeCegEdgeTimes,
  normalizeCegNodeTimes,
  parseCegEdgeCanonical,
  parseCegNodeCanonical,
  requireCanonicalCegUtcInstant,
  type CegEdge,
  type CegNode,
  type CegStoreAppendResult,
  type CegStorePort,
  validateCegEdge,
  validateCegNode,
  validAt,
} from '@solstice/civic-integrity/graph';

import { isUniqueViolation } from '../postgres/write.ts';
import { withClient } from '../postgres/pools.ts';

export type PgCegStore = CegStorePort;

export function createPgCegStore(pool: Pool): PgCegStore {
  const rejectNonCanonical = (instant: UtcInstant): CegStoreAppendResult | null => {
    try {
      requireCanonicalCegUtcInstant(instant);
      return null;
    } catch {
      return { ok: false, code: 'NON_CANONICAL_INSTANT' };
    }
  };

  const listNodes = async (): Promise<readonly CegNode[]> => {
    const result = await pool.query<{ body_canonical: string }>(
      `SELECT body_canonical FROM civic_integrity.ceg_node ORDER BY node_id ASC`,
    );
    return Object.freeze(result.rows.map((row) => parseCegNodeCanonical(row.body_canonical)));
  };

  const listEdges = async (): Promise<readonly CegEdge[]> => {
    const result = await pool.query<{ body_canonical: string }>(
      `SELECT body_canonical FROM civic_integrity.ceg_edge ORDER BY edge_id ASC`,
    );
    return Object.freeze(result.rows.map((row) => parseCegEdgeCanonical(row.body_canonical)));
  };

  const appendNode = async (node: CegNode): Promise<CegStoreAppendResult> => {
    for (const instant of [node.validTime, node.knowableAt, node.recordedAt]) {
      const reject = rejectNonCanonical(instant);
      if (reject) {
        return reject;
      }
    }
    const normalized = normalizeCegNodeTimes(node);
    const validation = validateCegNode(normalized);
    if (!validation.ok) {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
    const body = cegEntityCanonicalJson(normalized);
    try {
      await withClient(pool, async (client) => {
        await client.query(
          `INSERT INTO civic_integrity.ceg_node
             (node_id, kind, version, valid_time, knowable_at, recorded_at, supersedes, body_canonical)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            normalized.nodeId,
            normalized.kind,
            normalized.version.toString(),
            normalized.validTime,
            normalized.knowableAt,
            normalized.recordedAt,
            normalized.supersedes ?? null,
            body,
          ],
        );
      });
      return { ok: true };
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { ok: false, code: 'DUPLICATE_ID' };
      }
      throw error;
    }
  };

  const appendEdge = async (edge: CegEdge): Promise<CegStoreAppendResult> => {
    for (const instant of [edge.validTime, edge.knowableAt, edge.recordedAt]) {
      const reject = rejectNonCanonical(instant);
      if (reject) {
        return reject;
      }
    }
    const normalized = normalizeCegEdgeTimes(edge);
    const validation = validateCegEdge(normalized);
    if (!validation.ok) {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
    const body = cegEntityCanonicalJson(normalized);
    try {
      await withClient(pool, async (client) => {
        await client.query(
          `INSERT INTO civic_integrity.ceg_edge
             (edge_id, kind, version, valid_time, knowable_at, recorded_at, supersedes, from_node_id, to_node_id, body_canonical)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            normalized.edgeId,
            normalized.kind,
            normalized.version.toString(),
            normalized.validTime,
            normalized.knowableAt,
            normalized.recordedAt,
            normalized.supersedes ?? null,
            normalized.fromNodeId,
            normalized.toNodeId,
            body,
          ],
        );
      });
      return { ok: true };
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { ok: false, code: 'DUPLICATE_ID' };
      }
      throw error;
    }
  };

  return Object.freeze({
    appendNode,
    appendEdge,
    listNodes,
    listEdges,
    asKnown: async (at: UtcInstant) => asKnown(await listNodes(), await listEdges(), at),
    asPublished: async (at: UtcInstant) => asPublished(await listNodes(), await listEdges(), at),
    validAt: async (at: UtcInstant) => validAt(await listNodes(), await listEdges(), at),
  });
}
