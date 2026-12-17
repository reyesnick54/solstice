import type { ReyBeamEnvelopeDigest } from '../ids.ts';
import {
  REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
  validateWave2SettlementAttempt,
  type ReyBeamWave2SettlementAttempt,
} from '../settlement/wave2-path.ts';
import type { ReyBeamBorrowedLinkTransportAdapterMetadata } from './port.ts';

export const REYBEAM_WAVE3_RELEASE_GATE_MARKER = 'reybeam.wave3.release-gate/v1' as const;

export type ReyBeamWave3ReleaseGateViolationCode =
  | 'LIVE_DEPENDENCY_REACHABLE'
  | 'NON_SYNTHETIC_VALUE'
  | 'NON_CANONICAL_SETTLEMENT_PATH'
  | 'ENVELOPE_DIGEST_ALTERED'
  | 'NON_PARTICIPANT_RELAY';

export type ReyBeamWave3ReleaseGateViolation = Readonly<{
  readonly code: ReyBeamWave3ReleaseGateViolationCode;
  readonly detail: string;
}>;

export type ReyBeamRelayEventRecord = Readonly<{
  readonly relay_node_participant: boolean;
  readonly relay_attempted: boolean;
}>;

export type ReyBeamWave3ReleaseGateInput = Readonly<{
  readonly adapter_metadata: ReyBeamBorrowedLinkTransportAdapterMetadata;
  /** End-to-end envelope_digest observations (must remain stable). */
  readonly envelope_digest_trace: readonly ReyBeamEnvelopeDigest[];
  readonly settlement_attempts: readonly ReyBeamWave2SettlementAttempt[];
  readonly relay_events: readonly ReyBeamRelayEventRecord[];
  /** Fixture/synthetic economic values only in simulation. */
  readonly economic_values_synthetic: boolean;
}>;

export type ReyBeamWave3ReleaseGateResult = Readonly<{
  readonly marker: typeof REYBEAM_WAVE3_RELEASE_GATE_MARKER;
  readonly passed: boolean;
  readonly violations: readonly ReyBeamWave3ReleaseGateViolation[];
}>;

function violation(
  code: ReyBeamWave3ReleaseGateViolationCode,
  detail: string,
): ReyBeamWave3ReleaseGateViolation {
  return Object.freeze({ code, detail });
}

export function evaluateReyBeamWave3ReleaseGate(
  input: ReyBeamWave3ReleaseGateInput,
): ReyBeamWave3ReleaseGateResult {
  const violations: ReyBeamWave3ReleaseGateViolation[] = [];

  if (input.adapter_metadata.live_dependency_reachable) {
    violations.push(
      violation(
        'LIVE_DEPENDENCY_REACHABLE',
        'a real radio or network dependency must not be reachable in simulation release',
      ),
    );
  }
  if (!input.economic_values_synthetic) {
    violations.push(
      violation('NON_SYNTHETIC_VALUE', 'release gate requires synthetic economic values only'),
    );
  }

  for (const attempt of input.settlement_attempts) {
    const settlementViolation = validateWave2SettlementAttempt(attempt);
    if (settlementViolation) {
      violations.push(violation('NON_CANONICAL_SETTLEMENT_PATH', settlementViolation.detail));
    }
  }

  const trace = input.envelope_digest_trace;
  if (trace.length > 1) {
    const expected = trace[0]!;
    for (let index = 1; index < trace.length; index += 1) {
      if (trace[index] !== expected) {
        violations.push(
          violation(
            'ENVELOPE_DIGEST_ALTERED',
            `envelope_digest changed between hop ${index - 1} and ${index}`,
          ),
        );
        break;
      }
    }
  }

  for (const event of input.relay_events) {
    if (event.relay_attempted && !event.relay_node_participant) {
      violations.push(
        violation(
          'NON_PARTICIPANT_RELAY',
          'non-participating node attempted to relay a frame',
        ),
      );
    }
  }

  return Object.freeze({
    marker: REYBEAM_WAVE3_RELEASE_GATE_MARKER,
    passed: violations.length === 0,
    violations: Object.freeze(violations),
  });
}

/** Builds a passing baseline input for tests and rehearsal. */
export function syntheticWave3ReleaseGateBaseline(
  adapter: ReyBeamBorrowedLinkTransportAdapterMetadata,
  envelope_digest: ReyBeamEnvelopeDigest,
): ReyBeamWave3ReleaseGateInput {
  return Object.freeze({
    adapter_metadata: adapter,
    envelope_digest_trace: Object.freeze([envelope_digest, envelope_digest]),
    settlement_attempts: Object.freeze([
      Object.freeze({
        path_id: REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
        intent_materialized: true,
        kernel_submitted: true,
        kernel_decision: 'ALLOW',
        execution_authority_verified: true,
        journal_posted: true,
        evidence_sealed: true,
      }),
    ]),
    relay_events: Object.freeze([]),
    economic_values_synthetic: true,
  });
}