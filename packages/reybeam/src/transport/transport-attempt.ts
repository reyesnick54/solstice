import type { UtcInstant } from '@solstice/domain';

import type { ApplicationObjectIdentity, ImmutableApplicationObject } from '../application/application-object.ts';
import { applicationObjectIdentity } from '../application/application-object.ts';
import type {
  ReyBeamAttemptId,
  ReyBeamBundleId,
  ReyBeamDomain,
  ReyBeamObjectId,
  ReyBeamTransportProfile,
} from '../ids.ts';

export type RemainingLifetimeBound = Readonly<{
  /** Copied from the immutable object's lifetime; relays cannot push this later. */
  readonly deadline: UtcInstant;
}>;

export type FragmentProgress = Readonly<{
  fragments_total: number;
  fragments_delivered: number;
}>;

export type DurableHandoffState =
  | Readonly<{ readonly kind: 'none' }>
  | Readonly<{ readonly kind: 'queued'; readonly holder_domain: ReyBeamDomain }>
  | Readonly<{
      readonly kind: 'handed_off';
      readonly holder_domain: ReyBeamDomain;
      readonly at: UtcInstant;
    }>;

export type TransportRetries = Readonly<{
  readonly count: number;
  readonly last_outcome?: string;
}>;

/** Relay-visible routing hint; may change in transit without touching the application object. */
export type NextContactHint = Readonly<{
  readonly route_id: string;
  readonly suggested_contact_at: UtcInstant;
  readonly note?: string;
}>;

/**
 * Mutable transport record. Identity and lifetime bound are fixed at bind time
 * and carried in readonly fields so relays cannot re-author or renew the object.
 */
export type TransportAttempt = Readonly<{
  readonly attempt_id: ReyBeamAttemptId;
  readonly object_id: ReyBeamObjectId;
  readonly immutable_binding: ApplicationObjectIdentity;
  readonly remaining_lifetime_bound: RemainingLifetimeBound;
  /** Per-attempt transport clock; independent of application renewal in transit observations. */
  readonly transport_lifetime_deadline: UtcInstant;
}> &
  Readonly<{
    outer_bundle_id?: ReyBeamBundleId;
    ingress_domain: ReyBeamDomain;
    egress_domain: ReyBeamDomain;
    selected_profile: ReyBeamTransportProfile;
    fragment_progress: FragmentProgress;
    durable_handoff_state: DurableHandoffState;
    retries: TransportRetries;
    next_contact_hint: NextContactHint | null;
  }>;

type ImmutableApplicationFieldKeys =
  | 'object_id'
  | 'object_key'
  | 'envelope_digest'
  | 'economic_terms'
  | 'recipient_authority'
  | 'lifetime_deadline';

/**
 * Fields relays may update while an object is in transit. Disjoint from every
 * {@link ImmutableApplicationFieldKeys} key — enforced at compile time.
 */
export type TransitObservationPatch = Partial<
  Pick<
    TransportAttempt,
    | 'outer_bundle_id'
    | 'ingress_domain'
    | 'egress_domain'
    | 'selected_profile'
    | 'fragment_progress'
    | 'durable_handoff_state'
    | 'retries'
    | 'next_contact_hint'
  >
>;

type _AssertTransitPatchDisjointFromImmutable =
  Extract<keyof TransitObservationPatch, ImmutableApplicationFieldKeys> extends never
    ? true
    : never;

/** Compile-time guard: a transit patch must not name immutable application fields. */
export const transitPatchDisjointFromImmutable: _AssertTransitPatchDisjointFromImmutable = true;

export type CreateTransportAttemptInput = Readonly<{
  attempt_id: ReyBeamAttemptId;
  ingress_domain: ReyBeamDomain;
  egress_domain: ReyBeamDomain;
  selected_profile: ReyBeamTransportProfile;
  fragment_progress: FragmentProgress;
  durable_handoff_state: DurableHandoffState;
  retries: TransportRetries;
  next_contact_hint?: NextContactHint | null;
  outer_bundle_id?: ReyBeamBundleId;
  /** Defaults to the application lifetime_deadline when omitted. Must not exceed it. */
  transport_lifetime_deadline?: UtcInstant;
}>;

function freezeBinding(binding: ApplicationObjectIdentity): ApplicationObjectIdentity {
  return Object.freeze({ ...binding });
}

function freezeRemainingBound(bound: RemainingLifetimeBound): RemainingLifetimeBound {
  return Object.freeze({ ...bound });
}

function earlierUtcInstant(left: UtcInstant, right: UtcInstant): UtcInstant {
  return Date.parse(left) <= Date.parse(right) ? left : right;
}

function resolveTransportLifetimeDeadline(
  object: ImmutableApplicationObject,
  requested: UtcInstant | undefined,
): UtcInstant {
  const candidate = requested ?? object.lifetime_deadline;
  return earlierUtcInstant(candidate, object.lifetime_deadline);
}

/**
 * Binds a new transport attempt to an immutable application object.
 * Copies object identity and lifetime bound; no relay path can widen either afterward.
 */
export function createTransportAttempt(
  object: ImmutableApplicationObject,
  input: CreateTransportAttemptInput,
): TransportAttempt {
  const binding = freezeBinding(applicationObjectIdentity(object));
  const remaining_lifetime_bound = freezeRemainingBound(
    Object.freeze({ deadline: object.lifetime_deadline }),
  );
  const transport_lifetime_deadline = resolveTransportLifetimeDeadline(
    object,
    input.transport_lifetime_deadline,
  );
  return Object.freeze({
    attempt_id: input.attempt_id,
    object_id: object.object_id,
    immutable_binding: binding,
    remaining_lifetime_bound,
    transport_lifetime_deadline,
    ...(input.outer_bundle_id !== undefined ? { outer_bundle_id: input.outer_bundle_id } : {}),
    ingress_domain: input.ingress_domain,
    egress_domain: input.egress_domain,
    selected_profile: input.selected_profile,
    fragment_progress: Object.freeze({ ...input.fragment_progress }),
    durable_handoff_state: Object.freeze(
      input.durable_handoff_state.kind === 'handed_off'
        ? { ...input.durable_handoff_state }
        : input.durable_handoff_state.kind === 'queued'
          ? { ...input.durable_handoff_state }
          : { kind: 'none' },
    ),
    retries: Object.freeze({ ...input.retries }),
    next_contact_hint: input.next_contact_hint ?? null,
  });
}

function mergeTransitPatch(
  attempt: TransportAttempt,
  patch: TransitObservationPatch,
): TransportAttempt {
  const outer_bundle_id =
    patch.outer_bundle_id !== undefined ? patch.outer_bundle_id : attempt.outer_bundle_id;

  return Object.freeze({
    attempt_id: attempt.attempt_id,
    object_id: attempt.object_id,
    immutable_binding: attempt.immutable_binding,
    remaining_lifetime_bound: attempt.remaining_lifetime_bound,
    transport_lifetime_deadline: attempt.transport_lifetime_deadline,
    ...(outer_bundle_id !== undefined ? { outer_bundle_id } : {}),
    ingress_domain: patch.ingress_domain ?? attempt.ingress_domain,
    egress_domain: patch.egress_domain ?? attempt.egress_domain,
    selected_profile: patch.selected_profile ?? attempt.selected_profile,
    fragment_progress: patch.fragment_progress
      ? Object.freeze({ ...patch.fragment_progress })
      : attempt.fragment_progress,
    durable_handoff_state: patch.durable_handoff_state
      ? Object.freeze(
          patch.durable_handoff_state.kind === 'handed_off'
            ? { ...patch.durable_handoff_state }
            : patch.durable_handoff_state.kind === 'queued'
              ? { ...patch.durable_handoff_state }
              : { kind: 'none' },
        )
      : attempt.durable_handoff_state,
    retries: patch.retries ? Object.freeze({ ...patch.retries }) : attempt.retries,
    next_contact_hint:
      patch.next_contact_hint !== undefined ? patch.next_contact_hint : attempt.next_contact_hint,
  });
}

/**
 * Applies relay-only observations. Never accepts economic terms, recipient authority,
 * lifetime renewal, or digest changes.
 */
export function applyTransitObservation(
  attempt: TransportAttempt,
  patch: TransitObservationPatch,
): TransportAttempt {
  return mergeTransitPatch(attempt, patch);
}

/** Appends a route hint for the next hop without touching immutable object identity. */
export function addRouteHint(attempt: TransportAttempt, hint: NextContactHint): TransportAttempt {
  return mergeTransitPatch(attempt, { next_contact_hint: hint });
}

/**
 * Transport-layer update channel. The application object type is intentionally
 * absent so transit code cannot re-author or renew object lifetime.
 */
export type TransportOnlyUpdate = (
  attempt: TransportAttempt,
) => TransportAttempt;