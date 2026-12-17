import { validateWave2SettlementAttempt } from '../settlement/wave2-path.ts';
import { isMessagingContentEndToEndEncrypted, looksLikeUtf8PlaintextPayload } from './envelope.ts';
import {
  REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
  type ReyBeamWave2SettlementAttempt,
} from '../settlement/wave2-path.ts';
import { sealMessagingContentForSimulation } from './envelope.ts';
import type { ReyBeamMessagingAdapterMetadata } from './port.ts';
import type { ReyBeamContentExposureSite, ReyBeamObservedContentKind } from './content-exposure.ts';
import { validateContentExposureAtSite } from './content-exposure.ts';

export const REYBEAM_WAVE4_MESSAGING_RELEASE_GATE_MARKER =
  'reybeam.wave4.messaging.release-gate/v1' as const;

export type ReyBeamWave4MessagingReleaseGateViolationCode =
  | 'LIVE_PUSH_OR_NETWORK_REACHABLE'
  | 'MESSAGE_NOT_E2E_ENCRYPTED'
  | 'PLAINTEXT_AT_RELAY'
  | 'PLAINTEXT_AT_GLOBAL_PLANE'
  | 'NON_CANONICAL_SETTLEMENT_PATH'
  | 'UNAPPROVED_SENDER_DELIVERED';

export type ReyBeamWave4MessagingReleaseGateViolation = Readonly<{
  readonly code: ReyBeamWave4MessagingReleaseGateViolationCode;
  readonly detail: string;
}>;

export type ReyBeamMessagingContentObservation = Readonly<{
  readonly site: ReyBeamContentExposureSite;
  readonly bytes_observed: Uint8Array;
  readonly classified_as: ReyBeamObservedContentKind;
}>;

export type ReyBeamWave4MessagingReleaseGateInput = Readonly<{
  readonly adapter_metadata: ReyBeamMessagingAdapterMetadata;
  readonly outbound_content_samples: readonly Uint8Array[];
  readonly content_observations: readonly ReyBeamMessagingContentObservation[];
  readonly settlement_attempts: readonly ReyBeamWave2SettlementAttempt[];
  readonly unapproved_sender_delivery_observed: boolean;
}>;

export type ReyBeamWave4MessagingReleaseGateResult = Readonly<{
  readonly marker: typeof REYBEAM_WAVE4_MESSAGING_RELEASE_GATE_MARKER;
  readonly passed: boolean;
  readonly violations: readonly ReyBeamWave4MessagingReleaseGateViolation[];
}>;

function violation(
  code: ReyBeamWave4MessagingReleaseGateViolationCode,
  detail: string,
): ReyBeamWave4MessagingReleaseGateViolation {
  return Object.freeze({ code, detail });
}

export function evaluateReyBeamWave4MessagingReleaseGate(
  input: ReyBeamWave4MessagingReleaseGateInput,
): ReyBeamWave4MessagingReleaseGateResult {
  const violations: ReyBeamWave4MessagingReleaseGateViolation[] = [];
  const meta = input.adapter_metadata;

  if (meta.live_push_provider_reachable || meta.live_network_reachable) {
    violations.push(
      violation(
        'LIVE_PUSH_OR_NETWORK_REACHABLE',
        'simulation release must not reach a live push/notification provider or network',
      ),
    );
  }

  for (const sample of input.outbound_content_samples) {
    if (!isMessagingContentEndToEndEncrypted(sample)) {
      violations.push(
        violation('MESSAGE_NOT_E2E_ENCRYPTED', 'message content must be COSE_Encrypt0 end-to-end encrypted'),
      );
      break;
    }
  }

  for (const row of input.content_observations) {
    const classified =
      row.classified_as === 'plaintext' || looksLikeUtf8PlaintextPayload(row.bytes_observed)
        ? 'plaintext'
        : row.classified_as;
    const exposureViolation = validateContentExposureAtSite(row.site, classified);
    if (exposureViolation) {
      violations.push(
        violation(
          row.site === 'relay' ? 'PLAINTEXT_AT_RELAY' : 'PLAINTEXT_AT_GLOBAL_PLANE',
          exposureViolation.detail,
        ),
      );
    }
  }

  for (const attempt of input.settlement_attempts) {
    const settlementViolation = validateWave2SettlementAttempt(attempt);
    if (settlementViolation) {
      violations.push(violation('NON_CANONICAL_SETTLEMENT_PATH', settlementViolation.detail));
    }
  }

  if (input.unapproved_sender_delivery_observed) {
    violations.push(
      violation('UNAPPROVED_SENDER_DELIVERED', 'unapproved sender must not deliver a message'),
    );
  }

  return Object.freeze({
    marker: REYBEAM_WAVE4_MESSAGING_RELEASE_GATE_MARKER,
    passed: violations.length === 0,
    violations: Object.freeze(violations),
  });
}

/** Builds a passing baseline input for tests and rehearsal. */
export function syntheticWave4MessagingReleaseGateBaseline(
  adapter: ReyBeamMessagingAdapterMetadata,
): ReyBeamWave4MessagingReleaseGateInput {
  const sample = sealMessagingContentForSimulation(
    Uint8Array.from(Buffer.from('wave4-release-gate-baseline', 'utf8')),
  );
  return Object.freeze({
    adapter_metadata: adapter,
    outbound_content_samples: Object.freeze([sample]),
    content_observations: Object.freeze([]),
    settlement_attempts: Object.freeze([
      Object.freeze({
        path_id: REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
        intent_materialized: false,
        kernel_submitted: false,
        journal_posted: false,
        evidence_sealed: false,
      }),
    ]),
    unapproved_sender_delivery_observed: false,
  });
}