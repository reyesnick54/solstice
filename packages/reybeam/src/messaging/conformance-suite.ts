import { asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';

import { asReyBeamEnvelopeDigest } from '../ids.ts';
import { moneyRequestSettlesOnMessagingPath } from './delivery-read.ts';
import { evaluateApprovedSenderConsent } from './sender-consent.ts';
import { evaluateFederationResidency } from './federation-residency.ts';
import { validateContentExposureAtSite } from './content-exposure.ts';
import type { ReyBeamMessagingPort } from './port.ts';

export const REYBEAM_MESSAGING_CONFORMANCE_QUALIFIED =
  'reybeam.messaging.conformance/qualified/v1' as const;

export type MessagingConformanceCaseId =
  | 'DELIVERY_VS_READ'
  | 'APPROVED_SENDER_CONSENT'
  | 'FEDERATION_RESIDENCY'
  | 'GLOBAL_PLANE_NO_RAW_CONTENT';

export type MessagingConformanceCaseResult = Readonly<{
  readonly case_id: MessagingConformanceCaseId;
  readonly passed: boolean;
  readonly detail?: string;
}>;

export type MessagingConformanceSuiteResult = Readonly<{
  readonly marker: typeof REYBEAM_MESSAGING_CONFORMANCE_QUALIFIED;
  readonly adapter_id: string;
  readonly qualified: boolean;
  readonly cases: readonly MessagingConformanceCaseResult[];
}>;

const FIXTURE_NOW = asUtcInstant('2026-12-17T12:00:00.000Z');
const FIXTURE_LATER = asUtcInstant('2026-12-17T12:05:00.000Z');

function caseResult(
  case_id: MessagingConformanceCaseId,
  passed: boolean,
  detail?: string,
): MessagingConformanceCaseResult {
  if (detail === undefined) {
    return Object.freeze({ case_id, passed });
  }
  return Object.freeze({ case_id, passed, detail });
}

async function checkDeliveryVsRead(port: ReyBeamMessagingPort): Promise<MessagingConformanceCaseResult> {
  const textDeliver = await port.send({
    message_id: 'msg-delivery-read-text',
    sender_ref: 'sender.alice',
    recipient_ref: 'recipient.bob',
    kind: 'text',
    plaintext_body: Uint8Array.from(Buffer.from('hello conformance', 'utf8')),
  });
  if (!textDeliver.ok) {
    return caseResult('DELIVERY_VS_READ', false, textDeliver.code);
  }
  if (textDeliver.record.delivery.phase !== 'delivered') {
    return caseResult('DELIVERY_VS_READ', false, 'delivery must not imply read');
  }
  if (textDeliver.record.delivery.read_at !== null) {
    return caseResult('DELIVERY_VS_READ', false, 'read_at must be null before explicit read');
  }
  const readState = await port.markRead('msg-delivery-read-text', FIXTURE_LATER);
  if (!readState || readState.phase !== 'read') {
    return caseResult('DELIVERY_VS_READ', false, 'explicit read acknowledgment required');
  }

  const moneyDeliver = await port.send({
    message_id: 'msg-delivery-read-money',
    sender_ref: 'sender.alice',
    recipient_ref: 'recipient.bob',
    kind: 'money_request',
    plaintext_body: Uint8Array.from(Buffer.from('request 100', 'utf8')),
    requested_amount: Money.fromMinorUnits(10_000n, 'USD'),
  });
  if (!moneyDeliver.ok) {
    return caseResult('DELIVERY_VS_READ', false, moneyDeliver.code);
  }
  if (moneyRequestSettlesOnMessagingPath()) {
    return caseResult('DELIVERY_VS_READ', false, 'money request must not settle on messaging path');
  }
  return caseResult('DELIVERY_VS_READ', true);
}

async function checkApprovedSenderConsent(
  port: ReyBeamMessagingPort,
): Promise<MessagingConformanceCaseResult> {
  const strangerAttempt = await port.send({
    message_id: 'msg-unapproved-sender',
    sender_ref: 'sender.stranger',
    recipient_ref: 'recipient.bob',
    kind: 'text',
    plaintext_body: Uint8Array.from(Buffer.from('blocked', 'utf8')),
  });
  if (strangerAttempt.ok) {
    return caseResult('APPROVED_SENDER_CONSENT', false, 'unapproved sender must not deliver');
  }
  if (strangerAttempt.code !== 'UNAPPROVED_SENDER') {
    return caseResult('APPROVED_SENDER_CONSENT', false, strangerAttempt.code);
  }
  const unapproved = evaluateApprovedSenderConsent('sender.stranger', {
    approved_sender_refs: new Set(['sender.alice']),
  });
  if (unapproved.disposition !== 'reject') {
    return caseResult('APPROVED_SENDER_CONSENT', false, 'consent gate must reject stranger');
  }
  const relayObservations = port.observedRelayContent();
  const globalObservations = port.observedGlobalPlaneContent();
  for (const kind of relayObservations) {
    if (validateContentExposureAtSite('relay', kind)) {
      return caseResult('APPROVED_SENDER_CONSENT', false, 'relay must not observe plaintext');
    }
  }
  for (const kind of globalObservations) {
    if (validateContentExposureAtSite('global_plane', kind)) {
      return caseResult('APPROVED_SENDER_CONSENT', false, 'global plane must not observe raw content');
    }
  }
  return caseResult('APPROVED_SENDER_CONSENT', true);
}

function checkFederationResidency(port: ReyBeamMessagingPort): MessagingConformanceCaseResult {
  const home = port.recipient_home_cell;
  const breach = evaluateFederationResidency({
    recipient_home_cell: home,
    processing_cell: home === 'EU' ? 'US' : 'EU',
    destination_plane: 'sovereign_cell_store',
  });
  if (breach.disposition !== 'reject') {
    return caseResult('FEDERATION_RESIDENCY', false, 'cross-cell store must be rejected');
  }
  const ok = evaluateFederationResidency({
    recipient_home_cell: home,
    processing_cell: home,
    destination_plane: 'sovereign_cell_store',
  });
  if (ok.disposition !== 'allow') {
    return caseResult('FEDERATION_RESIDENCY', false, 'in-cell processing must be allowed');
  }
  return caseResult('FEDERATION_RESIDENCY', true);
}

function checkGlobalPlaneNoRawContent(port: ReyBeamMessagingPort): MessagingConformanceCaseResult {
  for (const kind of port.observedGlobalPlaneContent()) {
    const violation = validateContentExposureAtSite('global_plane', kind);
    if (violation) {
      return caseResult('GLOBAL_PLANE_NO_RAW_CONTENT', false, violation.detail);
    }
  }
  if (!port.observedGlobalPlaneContent().includes('digest_only')) {
    return caseResult(
      'GLOBAL_PLANE_NO_RAW_CONTENT',
      false,
      'global plane must observe digest_only routing metadata',
    );
  }
  return caseResult('GLOBAL_PLANE_NO_RAW_CONTENT', true);
}

function checkAdapterContract(port: ReyBeamMessagingPort): MessagingConformanceCaseResult | null {
  const meta = port.metadata;
  if (meta.simulation_only !== true || meta.kind !== 'SIMULATION') {
    return caseResult('DELIVERY_VS_READ', false, 'messaging adapter must be simulation-only');
  }
  if (meta.live_push_provider_reachable || meta.live_network_reachable) {
    return caseResult('DELIVERY_VS_READ', false, 'live push/network must be unreachable');
  }
  return null;
}

export async function runReyBeamMessagingConformanceSuite(
  port: ReyBeamMessagingPort,
): Promise<MessagingConformanceSuiteResult> {
  const adapterContract = checkAdapterContract(port);
  if (adapterContract) {
    return Object.freeze({
      marker: REYBEAM_MESSAGING_CONFORMANCE_QUALIFIED,
      adapter_id: port.metadata.adapter_id,
      qualified: false,
      cases: Object.freeze([adapterContract]),
    });
  }

  const cases: MessagingConformanceCaseResult[] = [
    await checkDeliveryVsRead(port),
    await checkApprovedSenderConsent(port),
    checkFederationResidency(port),
    checkGlobalPlaneNoRawContent(port),
  ];

  return Object.freeze({
    marker: REYBEAM_MESSAGING_CONFORMANCE_QUALIFIED,
    adapter_id: port.metadata.adapter_id,
    qualified: cases.every((row) => row.passed),
    cases: Object.freeze(cases),
  });
}

/** Fixture digest for tests that need a stable envelope reference. */
export const MESSAGING_CONFORMANCE_FIXTURE_DIGEST = asReyBeamEnvelopeDigest(
  'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
);

export const MESSAGING_CONFORMANCE_FIXTURE_NOW = FIXTURE_NOW;