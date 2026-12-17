import {
  bindReyBeamNotifyPort,
  deterministicNotificationAlertId,
  type ReyBeamNotificationAlert,
  type ReyBeamNotificationAlertId,
  type ReyBeamNotificationMilestoneEvent,
  type ReyBeamNotifyDeliverResult,
  type ReyBeamNotifyPort,
  type ResolveReyBeamNotificationAlertId,
} from '../messaging/notify-port.ts';

export type SimReyBeamNotifyAdapter = Readonly<{
  readonly port: ReyBeamNotifyPort;
  readonly resolveAlertId: ResolveReyBeamNotificationAlertId;
  deliveredAlerts(): readonly ReyBeamNotificationAlert[];
  reset(): void;
}>;

export type CreateSimReyBeamNotifyAdapterOptions = Readonly<{
  readonly resolveAlertId?: ResolveReyBeamNotificationAlertId;
}>;

/**
 * Deterministic in-memory notification adapter. Stands in for a push provider;
 * records delivered alerts in insertion order for tests and simulations.
 */
export function createSimReyBeamNotifyAdapter(
  options: CreateSimReyBeamNotifyAdapterOptions = {},
): SimReyBeamNotifyAdapter {
  const delivered: ReyBeamNotificationAlert[] = [];
  const resolveAlertId = options.resolveAlertId ?? deterministicNotificationAlertId;

  const port: ReyBeamNotifyPort = Object.freeze({
    kind: 'REYBEAM_NOTIFY_PORT',
    liveConnectivity: false,
    deliverAlert(alert: ReyBeamNotificationAlert): ReyBeamNotifyDeliverResult {
      delivered.push(alert);
      return Object.freeze({ ok: true, alert_id: alert.alert_id });
    },
  });

  return Object.freeze({
    port: bindReyBeamNotifyPort(port),
    resolveAlertId,
    deliveredAlerts() {
      return Object.freeze([...delivered]);
    },
    reset() {
      delivered.length = 0;
    },
  });
}

export function simNotificationAlertIdForEvent(
  event: ReyBeamNotificationMilestoneEvent,
): ReyBeamNotificationAlertId {
  return deterministicNotificationAlertId(event);
}