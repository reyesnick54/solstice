import type { Pool } from 'pg';

import type { SettlementCoordinationSnapshot } from '../../../treasury/src/atlas/mdcs/types.ts';
import { withClient } from '../postgres/pools.ts';

function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, item) => (typeof item === 'bigint' ? item.toString() : item));
}

/**
 * Persists settlement coordination snapshots into atlas.settlement_instruction (+ legs).
 * Financial execution remains in canonical owners; this is orchestration state only.
 */
export async function persistSettlementCoordinationSnapshot(
  pool: Pool,
  tenantId: string,
  snapshot: SettlementCoordinationSnapshot,
): Promise<void> {
  const instruction = snapshot.instruction;
  await withClient(pool, async (client) => {
    await client.query('BEGIN');
    try {
      await client.query(
        `INSERT INTO atlas.settlement_instruction
           (settlement_id, tenant_id, institution_id, original_action_intent_ref,
            idempotency_key, correlation_id, lifecycle_state, policy_version,
            execution_deadline, dvp_kind, body_canonical, workflow_generation, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14)
         ON CONFLICT (settlement_id) DO UPDATE SET
           lifecycle_state = EXCLUDED.lifecycle_state,
           body_canonical = EXCLUDED.body_canonical,
           workflow_generation = EXCLUDED.workflow_generation,
           updated_at = EXCLUDED.updated_at`,
        [
          instruction.settlementId,
          tenantId,
          instruction.institutionId,
          instruction.originalActionIntentRef,
          instruction.idempotencyKey,
          instruction.correlationId,
          instruction.lifecycleState,
          instruction.policyVersion,
          instruction.executionDeadline,
          instruction.dvpKind,
          canonicalJson(instruction),
          snapshot.workflowGeneration,
          instruction.createdAt,
          instruction.updatedAt,
        ],
      );

      for (const leg of instruction.legs) {
        await client.query(
          `INSERT INTO atlas.settlement_leg
             (leg_id, settlement_id, leg_kind, lifecycle_state, finality_stage,
              submission_ref, submission_attempt_count, idempotency_key, body_canonical)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
           ON CONFLICT (leg_id) DO UPDATE SET
             lifecycle_state = EXCLUDED.lifecycle_state,
             finality_stage = EXCLUDED.finality_stage,
             submission_ref = EXCLUDED.submission_ref,
             submission_attempt_count = EXCLUDED.submission_attempt_count,
             body_canonical = EXCLUDED.body_canonical`,
          [
            leg.legId,
            instruction.settlementId,
            leg.kind,
            leg.lifecycleState,
            leg.finality?.stage ?? null,
            leg.submissionRef,
            leg.submissionAttemptCount,
            leg.idempotencyKey,
            canonicalJson(leg),
          ],
        );
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  });
}