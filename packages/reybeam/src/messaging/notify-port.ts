import type { UtcInstant } from '@solstice/domain';
import { brandAs, type Brand } from '@solstice/domain';
import { sha256Hex } from '@solstice/security';

import { cborMap, encodeCanonicalCbor } from '../codec/cbor.ts';

/** User-visible milestones that may trigger a privacy-preserving device alert. */
export const REYBEAM_NOTIFICATION_MILESTONES = [
  'new_message',
  'payment_received',
  'money_request_pending',
] as const;

export type ReyBeamNotificationMilestone = (typeof REYBEAM_NOTIFICATION_MILESTONES)[number];

export type ReyBeamNotificationAlertId = Brand<string, 'ReyBeamNotificationAlertId'>;

export function asReyBeamNotificationAlertId(value: string): ReyBeamNotificationAlertId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('ReyBeamNotificationAlertId must be a non-empty string');
  }
  return brandAs<string, 'ReyBeamNotificationAlertId'>(trimmed);
}

export function isReyBeamNotificationMilestone(value: string): value is ReyBeamNotificationMilestone {
  return (REYBEAM_NOTIFICATION_MILESTONES as readonly string[]).includes(value);
}

/**
 * Milestone signal for alerting. Carries opaque correlation only — never message
 * body, amounts, or memo text. Those stay inside COSE-sealed application objects.
 */
export type ReyBeamNotificationMilestoneEvent = Readonly<{
  readonly milestone: ReyBeamNotificationMilestone;
  readonly recipient_ref: string;
  /** Opaque thread or object correlation (for example object_key); not decryptable content. */
  readonly correlation_ref: string;
  readonly raised_at: UtcInstant;
}>;

export type ReyBeamPolicyPermittedAlertContent = Readonly<{
  readonly title: string;
  readonly body: string;
}>;

/**
 * Alert payload safe for push/notification surfaces: static copy plus opaque refs.
 * No message body, balances, memos, or account identifiers beyond recipient_ref.
 */
export type ReyBeamNotificationAlert = Readonly<{
  readonly alert_id: ReyBeamNotificationAlertId;
  readonly milestone: ReyBeamNotificationMilestone;
  readonly recipient_ref: string;
  readonly correlation_ref: string;
  readonly title: string;
  readonly body: string;
  readonly raised_at: UtcInstant;
}>;

export type ReyBeamNotifyDeliverSuccess = Readonly<{
  readonly ok: true;
  readonly alert_id: ReyBeamNotificationAlertId;
}>;

export type ReyBeamNotifyDeliverFailure = Readonly<{
  readonly ok: false;
  readonly code: 'DELIVER_REJECTED';
  readonly detail: string;
}>;

export type ReyBeamNotifyDeliverResult = ReyBeamNotifyDeliverSuccess | ReyBeamNotifyDeliverFailure;

/**
 * Domain port for ReyBeam notification adapters. Simulation adapters implement
 * this under `src/testing` or `packages/persistence`; no live push providers.
 */
export type ReyBeamNotifyPort = Readonly<{
  readonly kind: 'REYBEAM_NOTIFY_PORT';
  readonly liveConnectivity: false;
  deliverAlert(alert: ReyBeamNotificationAlert): ReyBeamNotifyDeliverResult;
}>;

export function bindReyBeamNotifyPort(port: ReyBeamNotifyPort): ReyBeamNotifyPort {
  if (port.kind !== 'REYBEAM_NOTIFY_PORT') {
    throw new TypeError('ReyBeamNotifyPort.kind must be REYBEAM_NOTIFY_PORT');
  }
  if (port.liveConnectivity !== false) {
    throw new TypeError('ReyBeamNotifyPort.liveConnectivity must be false');
  }
  return Object.freeze(port);
}

export function notifyDeliverFailure(detail: string): ReyBeamNotifyDeliverFailure {
  return Object.freeze({ ok: false, code: 'DELIVER_REJECTED', detail });
}

export function milestoneDedupKey(event: ReyBeamNotificationMilestoneEvent): string {
  return `${event.milestone}\u001f${event.recipient_ref}\u001f${event.correlation_ref}`;
}

const MILESTONE_COPY: Record<ReyBeamNotificationMilestone, ReyBeamPolicyPermittedAlertContent> = {
  new_message: Object.freeze({
    title: 'New ReyBeam message',
    body: 'Open ReyBeam to read your encrypted message.',
  }),
  payment_received: Object.freeze({
    title: 'Payment received',
    body: 'Open ReyBeam to view settlement status.',
  }),
  money_request_pending: Object.freeze({
    title: 'Money request pending',
    body: 'Open ReyBeam to review the request. A request is not a settlement.',
  }),
};

export function buildPolicyPermittedAlertContent(
  milestone: ReyBeamNotificationMilestone,
): ReyBeamPolicyPermittedAlertContent {
  return MILESTONE_COPY[milestone];
}

export function notificationAlertContentBlob(alert: ReyBeamNotificationAlert): string {
  return `${alert.title} ${alert.body} ${alert.correlation_ref} ${alert.recipient_ref}`.toLowerCase();
}

export function alertContainsForbiddenContent(
  alert: ReyBeamNotificationAlert,
  forbidden: readonly string[],
): boolean {
  const blob = notificationAlertContentBlob(alert);
  return forbidden.some((token) => blob.includes(token.toLowerCase()));
}

export function assertReyBeamAlertContentPolicy(alert: ReyBeamNotificationAlert): void {
  if (!alert.title.trim() || !alert.body.trim()) {
    throw new TypeError('reybeam notification alert requires non-empty title and body');
  }
  const expected = buildPolicyPermittedAlertContent(alert.milestone);
  if (alert.title !== expected.title || alert.body !== expected.body) {
    throw new TypeError('reybeam notification alert copy must match policy-permitted static content');
  }
}

export interface ReyBeamNotificationDedupStore {
  hasRaised(dedup_key: string): boolean;
  markRaised(dedup_key: string, alert_id: ReyBeamNotificationAlertId): void;
}

export type RaiseMilestoneNotificationOutcome =
  | Readonly<{ readonly outcome: 'raised'; readonly alert: ReyBeamNotificationAlert }>
  | Readonly<{ readonly outcome: 'duplicate' }>
  | Readonly<{ readonly outcome: 'deliver_failed'; readonly failure: ReyBeamNotifyDeliverFailure }>;

export type ResolveReyBeamNotificationAlertId = (
  event: ReyBeamNotificationMilestoneEvent,
) => ReyBeamNotificationAlertId;

export function raiseMilestoneNotification(
  port: ReyBeamNotifyPort,
  dedup: ReyBeamNotificationDedupStore,
  event: ReyBeamNotificationMilestoneEvent,
  resolveAlertId: ResolveReyBeamNotificationAlertId,
): RaiseMilestoneNotificationOutcome {
  const bound = bindReyBeamNotifyPort(port);
  const dedupKey = milestoneDedupKey(event);
  if (dedup.hasRaised(dedupKey)) {
    return Object.freeze({ outcome: 'duplicate' });
  }

  const copy = buildPolicyPermittedAlertContent(event.milestone);
  const alert = Object.freeze({
    alert_id: resolveAlertId(event),
    milestone: event.milestone,
    recipient_ref: event.recipient_ref,
    correlation_ref: event.correlation_ref,
    title: copy.title,
    body: copy.body,
    raised_at: event.raised_at,
  });
  assertReyBeamAlertContentPolicy(alert);

  const delivered = bound.deliverAlert(alert);
  if (!delivered.ok) {
    return Object.freeze({ outcome: 'deliver_failed', failure: delivered });
  }

  dedup.markRaised(dedupKey, alert.alert_id);
  return Object.freeze({ outcome: 'raised', alert });
}

export type InMemoryReyBeamNotificationDedupSnapshot = Readonly<{
  readonly raised: Readonly<Record<string, ReyBeamNotificationAlertId>>;
}>;

export type InMemoryReyBeamNotificationDedupStore = ReyBeamNotificationDedupStore & {
  snapshot(): InMemoryReyBeamNotificationDedupSnapshot;
  restore(snapshot: InMemoryReyBeamNotificationDedupSnapshot): void;
};

export function createInMemoryReyBeamNotificationDedupStore(): InMemoryReyBeamNotificationDedupStore {
  const raised = new Map<string, ReyBeamNotificationAlertId>();

  return {
    hasRaised(dedup_key) {
      return raised.has(dedup_key);
    },
    markRaised(dedup_key, alert_id) {
      raised.set(dedup_key, alert_id);
    },
    snapshot() {
      const record: Record<string, ReyBeamNotificationAlertId> = {};
      for (const [key, id] of [...raised.entries()].sort(([a], [b]) => a.localeCompare(b))) {
        record[key] = id;
      }
      return Object.freeze({ raised: Object.freeze(record) });
    },
    restore(snapshot) {
      raised.clear();
      for (const [key, id] of Object.entries(snapshot.raised)) {
        raised.set(key, id);
      }
    },
  };
}

const REYBEAM_NOTIFICATION_ALERT_ID_DOMAIN = 'reybeam.notification.alert.v1' as const;

/** Canonical, replay-stable alert id for simulation adapters and tests. */
export function deterministicNotificationAlertId(
  event: ReyBeamNotificationMilestoneEvent,
): ReyBeamNotificationAlertId {
  const canonical = encodeCanonicalCbor(
    cborMap({
      domain: REYBEAM_NOTIFICATION_ALERT_ID_DOMAIN,
      milestone: event.milestone,
      recipient_ref: event.recipient_ref,
      correlation_ref: event.correlation_ref,
      raised_at: event.raised_at,
    }),
  );
  return asReyBeamNotificationAlertId(`reybeam-alert:${sha256Hex(Buffer.from(canonical))}`);
}