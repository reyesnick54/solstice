import type { UtcInstant } from '@solstice/domain';

/**
 * Stable identity reference for ReyBeam participants (e.g. HIN offline refs).
 * Consent evaluation keys on this ref only; sealed message content is not read here.
 */
export type ReyBeamIdentityRef = string & { readonly __reybeamIdentityRef: unique symbol };

export function asReyBeamIdentityRef(value: string): ReyBeamIdentityRef {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('ReyBeam identity ref is required');
  }
  return trimmed as ReyBeamIdentityRef;
}

export type ReyBeamInboundMessageKind = 'MESSAGE' | 'MONEY_REQUEST';

/**
 * Inbound beam at the consent gate. A money request is a message shape only;
 * it never implies ledger settlement from this layer.
 */
export type ReyBeamInboundMessage = Readonly<{
  readonly messageId: string;
  readonly senderRef: ReyBeamIdentityRef;
  readonly recipientRef: ReyBeamIdentityRef;
  readonly kind: ReyBeamInboundMessageKind;
  readonly receivedAt: UtcInstant;
}>;

export type ReyBeamContact = Readonly<{
  readonly identityRef: ReyBeamIdentityRef;
  readonly addedAt: UtcInstant;
  readonly label: string | null;
}>;

export type ReyBeamContactConsentPolicy = Readonly<{
  /** Senders permitted to beam a message to {@link ReyBeamContactBook.ownerIdentityRef}. */
  readonly messagingApproved: ReadonlySet<ReyBeamIdentityRef>;
  /** Senders permitted to request money from the owner (may differ from messaging). */
  readonly moneyRequestApproved: ReadonlySet<ReyBeamIdentityRef>;
}>;

export type ReyBeamConsentGateDelivered = Readonly<{
  readonly disposition: 'delivered';
  readonly message: ReyBeamInboundMessage;
}>;

export type ReyBeamConsentGateHeld = Readonly<{
  readonly disposition: 'held_pending_acceptance';
  readonly message: ReyBeamInboundMessage;
  readonly reason: 'SENDER_NOT_APPROVED_FOR_MESSAGING';
}>;

export type ReyBeamConsentGateRefused = Readonly<{
  readonly disposition: 'refused';
  readonly message: ReyBeamInboundMessage;
  readonly reason: 'SENDER_NOT_APPROVED_FOR_MONEY_REQUEST';
}>;

export type ReyBeamConsentGateOutcome =
  | ReyBeamConsentGateDelivered
  | ReyBeamConsentGateHeld
  | ReyBeamConsentGateRefused;

export type ReyBeamApproveHeldSenderOutcome = Readonly<{
  readonly senderRef: ReyBeamIdentityRef;
  readonly released: readonly ReyBeamInboundMessage[];
}>;

export type ReyBeamContactBookSnapshot = Readonly<{
  readonly ownerIdentityRef: ReyBeamIdentityRef;
  readonly contacts: readonly ReyBeamContact[];
  readonly policy: ReyBeamContactConsentPolicy;
  readonly delivered: readonly ReyBeamInboundMessage[];
  readonly held: readonly ReyBeamInboundMessage[];
}>;

export type ReyBeamContactBookInput = Readonly<{
  readonly ownerIdentityRef: ReyBeamIdentityRef;
  readonly initialPolicy?: Partial<{
    readonly messagingApproved: readonly ReyBeamIdentityRef[];
    readonly moneyRequestApproved: readonly ReyBeamIdentityRef[];
  }>;
}>;

export type ReyBeamContactBook = Readonly<{
  readonly ownerIdentityRef: ReyBeamIdentityRef;
  addContact(contact: ReyBeamContact): void;
  setMessagingApproved(senderRef: ReyBeamIdentityRef, approved: boolean): void;
  setMoneyRequestApproved(senderRef: ReyBeamIdentityRef, approved: boolean): void;
  ingestInbound(message: ReyBeamInboundMessage): ReyBeamConsentGateOutcome;
  approveHeldSender(senderRef: ReyBeamIdentityRef): ReyBeamApproveHeldSenderOutcome;
  snapshot(): ReyBeamContactBookSnapshot;
}>;

function freezePolicy(
  messagingApproved: ReadonlySet<ReyBeamIdentityRef>,
  moneyRequestApproved: ReadonlySet<ReyBeamIdentityRef>,
): ReyBeamContactConsentPolicy {
  return Object.freeze({
    messagingApproved,
    moneyRequestApproved,
  });
}

export function emptyContactConsentPolicy(): ReyBeamContactConsentPolicy {
  return freezePolicy(new Set(), new Set());
}

export function createContactConsentPolicy(input: {
  readonly messagingApproved?: readonly ReyBeamIdentityRef[];
  readonly moneyRequestApproved?: readonly ReyBeamIdentityRef[];
}): ReyBeamContactConsentPolicy {
  return freezePolicy(
    new Set(input.messagingApproved ?? []),
    new Set(input.moneyRequestApproved ?? []),
  );
}

export function isSenderApprovedForMessaging(
  policy: ReyBeamContactConsentPolicy,
  senderRef: ReyBeamIdentityRef,
): boolean {
  return policy.messagingApproved.has(senderRef);
}

export function isSenderApprovedForMoneyRequest(
  policy: ReyBeamContactConsentPolicy,
  senderRef: ReyBeamIdentityRef,
): boolean {
  return policy.moneyRequestApproved.has(senderRef);
}

/**
 * Pure consent evaluation. Does not queue or deliver; callers persist outcomes.
 */
export function evaluateInboundConsentGate(
  policy: ReyBeamContactConsentPolicy,
  message: ReyBeamInboundMessage,
): ReyBeamConsentGateOutcome {
  if (message.kind === 'MONEY_REQUEST') {
    if (!isSenderApprovedForMoneyRequest(policy, message.senderRef)) {
      return Object.freeze({
        disposition: 'refused',
        message,
        reason: 'SENDER_NOT_APPROVED_FOR_MONEY_REQUEST',
      });
    }
    return Object.freeze({
      disposition: 'delivered',
      message,
    });
  }

  if (!isSenderApprovedForMessaging(policy, message.senderRef)) {
    return Object.freeze({
      disposition: 'held_pending_acceptance',
      message,
      reason: 'SENDER_NOT_APPROVED_FOR_MESSAGING',
    });
  }

  return Object.freeze({
    disposition: 'delivered',
    message,
  });
}

export function createReyBeamContactBook(input: ReyBeamContactBookInput): ReyBeamContactBook {
  const ownerIdentityRef = input.ownerIdentityRef;
  const contacts = new Map<ReyBeamIdentityRef, ReyBeamContact>();
  let messagingApproved = new Set<ReyBeamIdentityRef>(input.initialPolicy?.messagingApproved ?? []);
  let moneyRequestApproved = new Set<ReyBeamIdentityRef>(
    input.initialPolicy?.moneyRequestApproved ?? [],
  );
  const delivered: ReyBeamInboundMessage[] = [];
  const held: ReyBeamInboundMessage[] = [];

  const policy = (): ReyBeamContactConsentPolicy =>
    freezePolicy(messagingApproved, moneyRequestApproved);

  const applyOutcome = (outcome: ReyBeamConsentGateOutcome): ReyBeamConsentGateOutcome => {
    if (outcome.disposition === 'delivered') {
      delivered.push(outcome.message);
    } else if (outcome.disposition === 'held_pending_acceptance') {
      held.push(outcome.message);
    }
    return outcome;
  };

  return Object.freeze({
    ownerIdentityRef,

    addContact(contact: ReyBeamContact): void {
      contacts.set(contact.identityRef, Object.freeze({ ...contact }));
    },

    setMessagingApproved(senderRef: ReyBeamIdentityRef, approved: boolean): void {
      const next = new Set(messagingApproved);
      if (approved) {
        next.add(senderRef);
      } else {
        next.delete(senderRef);
      }
      messagingApproved = next;
    },

    setMoneyRequestApproved(senderRef: ReyBeamIdentityRef, approved: boolean): void {
      const next = new Set(moneyRequestApproved);
      if (approved) {
        next.add(senderRef);
      } else {
        next.delete(senderRef);
      }
      moneyRequestApproved = next;
    },

    ingestInbound(message: ReyBeamInboundMessage): ReyBeamConsentGateOutcome {
      if (message.recipientRef !== ownerIdentityRef) {
        throw new Error('inbound message recipient does not match contact book owner');
      }
      const outcome = evaluateInboundConsentGate(policy(), message);
      return applyOutcome(outcome);
    },

    approveHeldSender(senderRef: ReyBeamIdentityRef): ReyBeamApproveHeldSenderOutcome {
      const nextMessaging = new Set(messagingApproved);
      nextMessaging.add(senderRef);
      messagingApproved = nextMessaging;

      const released: ReyBeamInboundMessage[] = [];
      const stillHeld: ReyBeamInboundMessage[] = [];
      for (const item of held) {
        if (item.senderRef === senderRef) {
          released.push(item);
          delivered.push(item);
        } else {
          stillHeld.push(item);
        }
      }
      held.length = 0;
      held.push(...stillHeld);

      return Object.freeze({
        senderRef,
        released: Object.freeze([...released]),
      });
    },

    snapshot(): ReyBeamContactBookSnapshot {
      return Object.freeze({
        ownerIdentityRef,
        contacts: Object.freeze([...contacts.values()]),
        policy: policy(),
        delivered: Object.freeze([...delivered]),
        held: Object.freeze([...held]),
      });
    },
  });
}