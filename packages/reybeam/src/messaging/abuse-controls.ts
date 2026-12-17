import { addMs } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamDurableEvidencePort, ReyBeamDurableEvidenceRef } from '../durable/evidence-port.ts';
import { REYBEAM_DURABLE_EVENT_KINDS } from '../durable/taxonomy.ts';
import type { ReyBeamEnvelopeDigest, ReyBeamObjectId, ReyBeamObjectKey } from '../ids.ts';
import { participationGate, type ReyBeamLocalParticipation } from '../transport/relay-policy.ts';

/**
 * Consenting ReyBeam messaging endpoint. Delivery is only defined for this shape.
 */
export type ParticipatingMessagingEndpoint = Readonly<{
  readonly kind: 'reybeam_messaging_participant';
  readonly participant_ref: string;
  readonly messaging_consent: true;
}>;

export type NonParticipatingMessagingEndpoint = Readonly<{
  readonly kind: 'non_messaging_participant';
}>;

export type ReyBeamMessagingParticipation =
  | ParticipatingMessagingEndpoint
  | NonParticipatingMessagingEndpoint;

/** Recipient-local allowlist of sender identity refs (no message content). */
export type ReyBeamApprovedSenderPolicy = Readonly<{
  readonly approved_sender_refs: ReadonlySet<string>;
}>;

export const MESSAGING_DELIVERY_DENY_REASONS = [
  'NON_PARTICIPATING_RECIPIENT',
  'MESSAGING_CONSENT_WITHHELD',
  'SENDER_NOT_APPROVED',
  'SENDER_BLOCKED',
  'SENDER_RATE_LIMITED',
  'SENDER_FLOOD',
] as const;

export type MessagingDeliveryDenyReason = (typeof MESSAGING_DELIVERY_DENY_REASONS)[number];

/**
 * Opaque inbound delivery attempt. Policy uses identity refs and envelope digest only;
 * {@link sealed_ciphertext} is carried for transport binding and must not be decrypted here.
 */
export type MessagingOpaqueDeliveryAttempt = Readonly<{
  readonly sender_ref: string;
  readonly recipient_ref: string;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly sealed_ciphertext: Uint8Array;
}>;

export type MessagingAbuseControlConfig = Readonly<{
  /** Sustained per-sender delivery budget within {@link rate_window_ms}. */
  readonly max_deliveries_per_sender_per_window: number;
  readonly rate_window_ms: bigint;
  /** Short-window burst cap (flood protection). */
  readonly max_burst_deliveries_per_sender: number;
  readonly flood_window_ms: bigint;
}>;

export const DEFAULT_MESSAGING_ABUSE_CONTROLS: MessagingAbuseControlConfig = Object.freeze({
  max_deliveries_per_sender_per_window: 30,
  rate_window_ms: 3_600_000n,
  max_burst_deliveries_per_sender: 5,
  flood_window_ms: 10_000n,
});

type SenderWindowCounter = Readonly<{
  readonly count: number;
  readonly window_start: UtcInstant;
}>;

type SenderBurstCounter = Readonly<{
  readonly count: number;
  readonly window_start: UtcInstant;
}>;

export type MessagingAbuseControlState = Readonly<{
  readonly blocked_senders_by_recipient: ReadonlyMap<string, ReadonlySet<string>>;
  readonly rate_counters: ReadonlyMap<string, SenderWindowCounter>;
  readonly flood_counters: ReadonlyMap<string, SenderBurstCounter>;
}>;

export function createMessagingAbuseControlState(): MessagingAbuseControlState {
  return Object.freeze({
    blocked_senders_by_recipient: new Map(),
    rate_counters: new Map(),
    flood_counters: new Map(),
  });
}

export function isParticipatingMessagingEndpoint(
  local: ReyBeamMessagingParticipation,
): local is ParticipatingMessagingEndpoint {
  return local.kind === 'reybeam_messaging_participant';
}

/**
 * Messaging participation gate — delivery is only defined for consenting participants.
 */
export function messagingParticipationGate(
  local: ReyBeamMessagingParticipation,
): local is ParticipatingMessagingEndpoint {
  return isParticipatingMessagingEndpoint(local);
}

export function approvedSenderGate(
  policy: ReyBeamApprovedSenderPolicy,
  senderRef: string,
): boolean {
  return policy.approved_sender_refs.has(senderRef);
}

export function createApprovedSenderPolicy(senderRefs: Iterable<string>): ReyBeamApprovedSenderPolicy {
  return Object.freeze({ approved_sender_refs: new Set(senderRefs) });
}

function recipientBlockKey(recipientRef: string): string {
  return recipientRef;
}

function senderRateKey(recipientRef: string, senderRef: string): string {
  return `${recipientRef}\u0000${senderRef}`;
}

function isBlocked(state: MessagingAbuseControlState, recipientRef: string, senderRef: string): boolean {
  const blocked = state.blocked_senders_by_recipient.get(recipientBlockKey(recipientRef));
  return blocked?.has(senderRef) ?? false;
}

export function blockSender(
  state: MessagingAbuseControlState,
  recipientRef: string,
  senderRef: string,
): MessagingAbuseControlState {
  const key = recipientBlockKey(recipientRef);
  const nextBlocked = new Map(state.blocked_senders_by_recipient);
  const existing = new Set(nextBlocked.get(key) ?? []);
  existing.add(senderRef);
  nextBlocked.set(key, existing);
  return Object.freeze({
    blocked_senders_by_recipient: nextBlocked,
    rate_counters: state.rate_counters,
    flood_counters: state.flood_counters,
  });
}

export function unblockSender(
  state: MessagingAbuseControlState,
  recipientRef: string,
  senderRef: string,
): MessagingAbuseControlState {
  const key = recipientBlockKey(recipientRef);
  const nextBlocked = new Map(state.blocked_senders_by_recipient);
  const existing = new Set(nextBlocked.get(key) ?? []);
  existing.delete(senderRef);
  if (existing.size === 0) {
    nextBlocked.delete(key);
  } else {
    nextBlocked.set(key, existing);
  }
  return Object.freeze({
    blocked_senders_by_recipient: nextBlocked,
    rate_counters: state.rate_counters,
    flood_counters: state.flood_counters,
  });
}

export type MessagingDeliveryAllow = Readonly<{
  readonly disposition: 'allow';
}>;

export type MessagingDeliveryThrottle = Readonly<{
  readonly disposition: 'throttle';
  readonly reason: 'SENDER_RATE_LIMITED' | 'SENDER_FLOOD';
}>;

export type MessagingDeliveryDeny = Readonly<{
  readonly disposition: 'deny';
  readonly reason: MessagingDeliveryDenyReason;
}>;

export type MessagingDeliveryControlOutcome =
  | MessagingDeliveryAllow
  | MessagingDeliveryThrottle
  | MessagingDeliveryDeny;

function allow(): MessagingDeliveryAllow {
  return Object.freeze({ disposition: 'allow' });
}

function throttle(reason: MessagingDeliveryThrottle['reason']): MessagingDeliveryThrottle {
  return Object.freeze({ disposition: 'throttle', reason });
}

function deny(reason: MessagingDeliveryDenyReason): MessagingDeliveryDeny {
  return Object.freeze({ disposition: 'deny', reason });
}

function windowExpired(now: UtcInstant, windowStart: UtcInstant, windowMs: bigint): boolean {
  return now > addMs(windowStart, windowMs);
}

function readRateCount(
  state: MessagingAbuseControlState,
  recipientRef: string,
  senderRef: string,
  now: UtcInstant,
  windowMs: bigint,
): number {
  const entry = state.rate_counters.get(senderRateKey(recipientRef, senderRef));
  if (!entry || windowExpired(now, entry.window_start, windowMs)) {
    return 0;
  }
  return entry.count;
}

function readFloodCount(
  state: MessagingAbuseControlState,
  recipientRef: string,
  senderRef: string,
  now: UtcInstant,
  windowMs: bigint,
): number {
  const entry = state.flood_counters.get(senderRateKey(recipientRef, senderRef));
  if (!entry || windowExpired(now, entry.window_start, windowMs)) {
    return 0;
  }
  return entry.count;
}

/**
 * Deterministic, content-blind delivery controls layered after participation and approved-sender gates.
 * Never inspects or decrypts {@link MessagingOpaqueDeliveryAttempt.sealed_ciphertext}.
 */
export function evaluateMessagingDeliveryControls(
  state: MessagingAbuseControlState,
  recipient: ReyBeamMessagingParticipation,
  approvedSenders: ReyBeamApprovedSenderPolicy,
  attempt: MessagingOpaqueDeliveryAttempt,
  now: UtcInstant,
  config: MessagingAbuseControlConfig = DEFAULT_MESSAGING_ABUSE_CONTROLS,
): MessagingDeliveryControlOutcome {
  if (!messagingParticipationGate(recipient)) {
    return deny('NON_PARTICIPATING_RECIPIENT');
  }
  if (recipient.messaging_consent !== true) {
    return deny('MESSAGING_CONSENT_WITHHELD');
  }
  if (!approvedSenderGate(approvedSenders, attempt.sender_ref)) {
    return deny('SENDER_NOT_APPROVED');
  }
  if (isBlocked(state, attempt.recipient_ref, attempt.sender_ref)) {
    return deny('SENDER_BLOCKED');
  }

  const floodCount = readFloodCount(
    state,
    attempt.recipient_ref,
    attempt.sender_ref,
    now,
    config.flood_window_ms,
  );
  if (floodCount >= config.max_burst_deliveries_per_sender) {
    return throttle('SENDER_FLOOD');
  }

  const rateCount = readRateCount(
    state,
    attempt.recipient_ref,
    attempt.sender_ref,
    now,
    config.rate_window_ms,
  );
  if (rateCount >= config.max_deliveries_per_sender_per_window) {
    return throttle('SENDER_RATE_LIMITED');
  }

  return allow();
}

/**
 * Optional relay-side hook: participating relays may reuse the canonical {@link participationGate}
 * without reading ciphertext. Messaging delivery still requires {@link evaluateMessagingDeliveryControls}.
 */
export function relayParticipationAllowsForward(local: ReyBeamLocalParticipation): boolean {
  return participationGate(local);
}

function bumpCounter(
  counters: ReadonlyMap<string, SenderWindowCounter>,
  key: string,
  now: UtcInstant,
  windowMs: bigint,
): ReadonlyMap<string, SenderWindowCounter> {
  const next = new Map(counters);
  const entry = next.get(key);
  if (!entry || windowExpired(now, entry.window_start, windowMs)) {
    next.set(key, Object.freeze({ count: 1, window_start: now }));
    return next;
  }
  next.set(key, Object.freeze({ count: entry.count + 1, window_start: entry.window_start }));
  return next;
}

/** Records a delivery that passed {@link evaluateMessagingDeliveryControls} with disposition `allow`. */
export function recordAllowedMessagingDelivery(
  state: MessagingAbuseControlState,
  recipientRef: string,
  senderRef: string,
  now: UtcInstant,
  config: MessagingAbuseControlConfig = DEFAULT_MESSAGING_ABUSE_CONTROLS,
): MessagingAbuseControlState {
  const key = senderRateKey(recipientRef, senderRef);
  return Object.freeze({
    blocked_senders_by_recipient: state.blocked_senders_by_recipient,
    rate_counters: bumpCounter(state.rate_counters, key, now, config.rate_window_ms),
    flood_counters: bumpCounter(state.flood_counters, key, now, config.flood_window_ms),
  });
}

export const MESSAGING_ABUSE_REPORT_CATEGORIES = [
  'SPAM',
  'HARASSMENT',
  'IMPERSONATION',
  'OTHER',
] as const;

export type MessagingAbuseReportCategory = (typeof MESSAGING_ABUSE_REPORT_CATEGORIES)[number];

export type MessagingAbuseReportInput = Readonly<{
  readonly sender_ref: string;
  readonly recipient_ref: string;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly report_category: MessagingAbuseReportCategory;
  readonly observed_at: UtcInstant;
}>;

export type MessagingAbuseReportOutcome = Readonly<{
  readonly evidence: ReyBeamDurableEvidenceRef;
}>;

/**
 * Seals a minimized abuse report in the Evidence Vault. Reports bind identity refs and envelope digest only.
 */
export function sealMessagingAbuseReport(
  evidence: ReyBeamDurableEvidencePort,
  input: MessagingAbuseReportInput,
): MessagingAbuseReportOutcome {
  const ref = evidence.seal({
    kind: REYBEAM_DURABLE_EVENT_KINDS.MESSAGING_ABUSE_REPORTED,
    object_id: input.object_id,
    object_key: input.object_key,
    envelope_digest: input.envelope_digest,
    observed_at: input.observed_at,
    payload: Object.freeze({
      sender_ref: input.sender_ref,
      recipient_ref: input.recipient_ref,
      report_category: input.report_category,
    }),
  });
  return Object.freeze({ evidence: ref });
}