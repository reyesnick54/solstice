import { asUtcInstant, type UtcInstant } from '@solstice/domain';

export type ReyBeamMessageDeliveryPhase = 'undelivered' | 'delivered' | 'read';

export type ReyBeamMessageDeliveryState = Readonly<{
  readonly phase: ReyBeamMessageDeliveryPhase;
  readonly delivered_at: UtcInstant | null;
  readonly read_at: UtcInstant | null;
}>;

export const EMPTY_MESSAGE_DELIVERY_STATE: ReyBeamMessageDeliveryState = Object.freeze({
  phase: 'undelivered',
  delivered_at: null,
  read_at: null,
});

export type ReyBeamDeliveryReadTransitionFailure =
  | 'ALREADY_READ'
  | 'READ_BEFORE_DELIVERY'
  | 'DELIVERY_REGRESSION';

export type ReyBeamDeliveryTransitionResult =
  | Readonly<{ readonly ok: true; readonly state: ReyBeamMessageDeliveryState }>
  | Readonly<{ readonly ok: false; readonly code: ReyBeamDeliveryReadTransitionFailure }>;

export function markMessageDelivered(
  state: ReyBeamMessageDeliveryState,
  observedAt: string,
): ReyBeamDeliveryTransitionResult {
  const at = asUtcInstant(observedAt);
  if (state.phase === 'read') {
    return Object.freeze({ ok: false, code: 'DELIVERY_REGRESSION' });
  }
  if (state.phase === 'delivered') {
    return Object.freeze({
      ok: true,
      state: Object.freeze({ ...state, delivered_at: state.delivered_at ?? at }),
    });
  }
  return Object.freeze({
    ok: true,
    state: Object.freeze({ phase: 'delivered', delivered_at: at, read_at: null }),
  });
}

export function markMessageRead(
  state: ReyBeamMessageDeliveryState,
  observedAt: string,
): ReyBeamDeliveryTransitionResult {
  const at = asUtcInstant(observedAt);
  if (state.phase === 'read') {
    return Object.freeze({ ok: false, code: 'ALREADY_READ' });
  }
  if (state.phase !== 'delivered' || state.delivered_at === null) {
    return Object.freeze({ ok: false, code: 'READ_BEFORE_DELIVERY' });
  }
  return Object.freeze({
    ok: true,
    state: Object.freeze({ phase: 'read', delivered_at: state.delivered_at, read_at: at }),
  });
}

/** Money requests are messages; delivery and read never imply settlement. */
export function moneyRequestSettlesOnMessagingPath(): false {
  return false;
}