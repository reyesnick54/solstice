import { err, ok, type Result } from '@solstice/domain';

/** Wave 4 messaging: conversation threads and logical-clock ordering (domain-only). */
export const REYBEAM_WAVE4_MESSAGING = 4 as const;

/**
 * Wave 4 conversation thread model. Threads are keyed by consenting participants
 * plus a thread id; intra-thread order uses logical clocks only (never wall time).
 */

export type ReyBeamThreadId = string & { readonly __reybeamThreadId: unique symbol };

export function asReyBeamThreadId(value: string): ReyBeamThreadId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('ReyBeam thread id is required');
  }
  return trimmed as ReyBeamThreadId;
}

export type ReyBeamParticipantRef = string & { readonly __reybeamParticipantRef: unique symbol };

export function asReyBeamParticipantRef(value: string): ReyBeamParticipantRef {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('ReyBeam participant ref is required');
  }
  return trimmed as ReyBeamParticipantRef;
}

/**
 * Lamport-style logical clock carried on each message. Wall-clock fields on wire
 * objects are diagnostic only and must not influence {@link compareReyBeamLogicalClock}.
 */
export type ReyBeamLogicalClock = Readonly<{
  readonly counter: bigint;
  /** Originating writer/device ref; stabilizes total order when counters collide. */
  readonly originRef: string;
}>;

export type ReyBeamThreadKey = Readonly<{
  readonly threadId: ReyBeamThreadId;
  /** Canonical sorted participant set for the conversation. */
  readonly participants: readonly ReyBeamParticipantRef[];
}>;

export type ReyBeamThreadMessage = Readonly<{
  readonly objectId: string;
  readonly threadKey: ReyBeamThreadKey;
  readonly logicalClock: ReyBeamLogicalClock;
  readonly parentObjectId: string | null;
  /**
   * Optional device wall clock (e.g. wire `createdAtUnixSeconds`). Ignored for ordering.
   */
  readonly deviceCreatedAtUnixSeconds?: bigint;
}>;

export type ReyBeamThread = Readonly<{
  readonly key: ReyBeamThreadKey;
  readonly messages: readonly ReyBeamThreadMessage[];
}>;

export type ReyBeamThreadCatalog = Readonly<{
  readonly threads: ReadonlyMap<string, ReyBeamThread>;
  readonly messagesById: ReadonlyMap<string, ReyBeamThreadMessage>;
}>;

export type ReyBeamThreadMessageIngestFailure =
  | Readonly<{ readonly code: 'DUPLICATE_OBJECT_ID'; readonly objectId: string }>
  | Readonly<{ readonly code: 'PARENT_NOT_FOUND'; readonly parentObjectId: string }>
  | Readonly<{ readonly code: 'PARENT_WRONG_THREAD'; readonly parentObjectId: string }>
  | Readonly<{ readonly code: 'PARTICIPANTS_EMPTY' }>
  | Readonly<{ readonly code: 'PARTICIPANTS_DUPLICATE'; readonly participant: string }>
  | Readonly<{ readonly code: 'OBJECT_ID_INVALID' }>
  | Readonly<{ readonly code: 'LOGICAL_CLOCK_INVALID'; readonly reason: string }>
  | Readonly<{ readonly code: 'PARENT_SELF_REFERENCE'; readonly objectId: string }>;

const PARTICIPANT_SEP = '\u001f';

export function canonicalThreadParticipants(
  participants: readonly string[],
): Result<readonly ReyBeamParticipantRef[], ReyBeamThreadMessageIngestFailure> {
  if (participants.length === 0) {
    return err({ code: 'PARTICIPANTS_EMPTY' });
  }
  const normalized: ReyBeamParticipantRef[] = [];
  const seen = new Set<string>();
  for (const raw of participants) {
    const trimmed = raw.trim();
    if (!trimmed) {
      return err({ code: 'PARTICIPANTS_EMPTY' });
    }
    if (seen.has(trimmed)) {
      return err({ code: 'PARTICIPANTS_DUPLICATE', participant: trimmed });
    }
    seen.add(trimmed);
    normalized.push(asReyBeamParticipantRef(trimmed));
  }
  normalized.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return ok(Object.freeze(normalized));
}

export function createReyBeamThreadKey(
  threadId: string,
  participants: readonly string[],
): Result<ReyBeamThreadKey, ReyBeamThreadMessageIngestFailure> {
  const participantsResult = canonicalThreadParticipants(participants);
  if (!participantsResult.ok) {
    return participantsResult;
  }
  return ok(
    Object.freeze({
      threadId: asReyBeamThreadId(threadId),
      participants: participantsResult.value,
    }),
  );
}

export function serializeReyBeamThreadKey(key: ReyBeamThreadKey): string {
  return `${key.threadId}${PARTICIPANT_SEP}${key.participants.join(PARTICIPANT_SEP)}`;
}

export function validateReyBeamLogicalClock(
  clock: ReyBeamLogicalClock,
): Result<ReyBeamLogicalClock, ReyBeamThreadMessageIngestFailure> {
  if (typeof clock.counter !== 'bigint' || clock.counter < 0n) {
    return err({
      code: 'LOGICAL_CLOCK_INVALID',
      reason: 'counter must be a non-negative bigint',
    });
  }
  const origin = clock.originRef.trim();
  if (!origin) {
    return err({
      code: 'LOGICAL_CLOCK_INVALID',
      reason: 'originRef is required',
    });
  }
  return ok(Object.freeze({ counter: clock.counter, originRef: origin }));
}

/**
 * Total order for logical clocks. Tie-breakers: originRef, then objectId when provided.
 */
export function compareReyBeamLogicalClock(
  left: ReyBeamLogicalClock,
  right: ReyBeamLogicalClock,
  leftObjectId = '',
  rightObjectId = '',
): number {
  if (left.counter < right.counter) {
    return -1;
  }
  if (left.counter > right.counter) {
    return 1;
  }
  if (left.originRef < right.originRef) {
    return -1;
  }
  if (left.originRef > right.originRef) {
    return 1;
  }
  if (leftObjectId < rightObjectId) {
    return -1;
  }
  if (leftObjectId > rightObjectId) {
    return 1;
  }
  return 0;
}

export function compareReyBeamThreadMessageOrder(
  left: ReyBeamThreadMessage,
  right: ReyBeamThreadMessage,
): number {
  return compareReyBeamLogicalClock(
    left.logicalClock,
    right.logicalClock,
    left.objectId,
    right.objectId,
  );
}

export function sortReyBeamThreadMessages(
  messages: readonly ReyBeamThreadMessage[],
): ReyBeamThreadMessage[] {
  return [...messages].sort(compareReyBeamThreadMessageOrder);
}

export function nextReyBeamLogicalClock(
  local: ReyBeamLogicalClock,
  observed: ReyBeamLogicalClock | null,
  originRef: string,
): ReyBeamLogicalClock {
  const origin = originRef.trim();
  if (!origin) {
    throw new TypeError('originRef is required');
  }
  let max = local.counter;
  if (observed !== null) {
    if (observed.counter > max) {
      max = observed.counter;
    }
  }
  return Object.freeze({
    counter: max + 1n,
    originRef: origin,
  });
}

export function maxObservedLogicalClock(
  messages: readonly ReyBeamThreadMessage[],
): ReyBeamLogicalClock | null {
  let best: ReyBeamThreadMessage | null = null;
  for (const message of messages) {
    if (best === null || compareReyBeamThreadMessageOrder(best, message) < 0) {
      best = message;
    }
  }
  return best === null ? null : best.logicalClock;
}

export function emptyReyBeamThreadCatalog(): ReyBeamThreadCatalog {
  return Object.freeze({
    threads: new Map(),
    messagesById: new Map(),
  });
}

function validateParentReference(
  message: ReyBeamThreadMessage,
  messagesById: ReadonlyMap<string, ReyBeamThreadMessage>,
): Result<void, ReyBeamThreadMessageIngestFailure> {
  const parentId = message.parentObjectId;
  if (parentId === null) {
    return ok(undefined);
  }
  if (parentId === message.objectId) {
    return err({ code: 'PARENT_SELF_REFERENCE', objectId: message.objectId });
  }
  const parent = messagesById.get(parentId);
  if (parent === undefined) {
    return err({ code: 'PARENT_NOT_FOUND', parentObjectId: parentId });
  }
  if (serializeReyBeamThreadKey(parent.threadKey) !== serializeReyBeamThreadKey(message.threadKey)) {
    return err({ code: 'PARENT_WRONG_THREAD', parentObjectId: parentId });
  }
  return ok(undefined);
}

function validateThreadMessageStructure(
  message: ReyBeamThreadMessage,
): Result<ReyBeamThreadMessage, ReyBeamThreadMessageIngestFailure> {
  const objectId = message.objectId.trim();
  if (!objectId) {
    return err({ code: 'OBJECT_ID_INVALID' });
  }
  const clockResult = validateReyBeamLogicalClock(message.logicalClock);
  if (!clockResult.ok) {
    return clockResult;
  }
  const keyParticipants = canonicalThreadParticipants(message.threadKey.participants);
  if (!keyParticipants.ok) {
    return keyParticipants;
  }
  const normalized: ReyBeamThreadMessage = Object.freeze({
    objectId,
    threadKey: Object.freeze({
      threadId: message.threadKey.threadId,
      participants: keyParticipants.value,
    }),
    logicalClock: clockResult.value,
    parentObjectId:
      message.parentObjectId === null ? null : message.parentObjectId.trim() || null,
    ...(message.deviceCreatedAtUnixSeconds !== undefined
      ? { deviceCreatedAtUnixSeconds: message.deviceCreatedAtUnixSeconds }
      : {}),
  });
  if (normalized.parentObjectId !== null && !normalized.parentObjectId) {
    return err({ code: 'OBJECT_ID_INVALID' });
  }
  return ok(normalized);
}

export function ingestReyBeamThreadMessage(
  catalog: ReyBeamThreadCatalog,
  message: ReyBeamThreadMessage,
): Result<ReyBeamThreadCatalog, ReyBeamThreadMessageIngestFailure> {
  const validated = validateThreadMessageStructure(message);
  if (!validated.ok) {
    return validated;
  }
  const normalized = validated.value;
  if (catalog.messagesById.has(normalized.objectId)) {
    return err({ code: 'DUPLICATE_OBJECT_ID', objectId: normalized.objectId });
  }

  const parentCheck = validateParentReference(normalized, catalog.messagesById);
  if (!parentCheck.ok) {
    return parentCheck;
  }

  const messagesById = new Map(catalog.messagesById);
  messagesById.set(normalized.objectId, normalized);

  const threadId = serializeReyBeamThreadKey(normalized.threadKey);
  const priorThread = catalog.threads.get(threadId);
  const mergedMessages = sortReyBeamThreadMessages([
    ...(priorThread?.messages ?? []),
    normalized,
  ]);

  const threads = new Map(catalog.threads);
  threads.set(
    threadId,
    Object.freeze({
      key: normalized.threadKey,
      messages: Object.freeze(mergedMessages),
    }),
  );

  return ok(
    Object.freeze({
      threads,
      messagesById,
    }),
  );
}

/**
 * Build a thread catalog from an arbitrary arrival order. Parent messages may arrive
 * after replies only when ingested in separate passes; a single batch requires parents first.
 */
export function groupReyBeamThreadMessages(
  messages: readonly ReyBeamThreadMessage[],
): Result<ReyBeamThreadCatalog, ReyBeamThreadMessageIngestFailure> {
  const sorted = sortReyBeamThreadMessages(messages);
  let catalog = emptyReyBeamThreadCatalog();
  for (const message of sorted) {
    const ingested = ingestReyBeamThreadMessage(catalog, message);
    if (!ingested.ok) {
      return ingested;
    }
    catalog = ingested.value;
  }
  return ok(catalog);
}

export function threadMessageReplyReferencesParent(
  message: ReyBeamThreadMessage,
  catalog: ReyBeamThreadCatalog,
): boolean {
  if (message.parentObjectId === null) {
    return false;
  }
  const parent = catalog.messagesById.get(message.parentObjectId);
  if (parent === undefined) {
    return false;
  }
  return parent.objectId === message.parentObjectId;
}