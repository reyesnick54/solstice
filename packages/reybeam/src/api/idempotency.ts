/** Reserved before money-moving settlement completes; cleared or replaced with the final result on success. */
export const REYBEAM_COMMAND_IDEMPOTENCY_PENDING = Object.freeze({
  __reybeam_idempotency: 'PENDING',
} as const);

export function isReyBeamCommandIdempotencyPending(result: unknown): boolean {
  return (
    typeof result === 'object' &&
    result !== null &&
    '__reybeam_idempotency' in result &&
    (result as { readonly __reybeam_idempotency: string }).__reybeam_idempotency === 'PENDING'
  );
}

export type ReyBeamCommandIdempotencyRecord<T> = Readonly<{
  readonly idempotencyKey: string;
  readonly command: string;
  readonly fingerprint: string;
  readonly result: T;
}>;

export type ReyBeamCommandIdempotencyBeginOutcome =
  | Readonly<{ readonly kind: 'execute' }>
  | Readonly<{ readonly kind: 'replay'; readonly record: ReyBeamCommandIdempotencyRecord<unknown> }>
  | Readonly<{ readonly kind: 'in_progress' }>
  | Readonly<{ readonly kind: 'fingerprint_conflict' }>;

export type ReyBeamCommandIdempotencyStore = Readonly<{
  get(input: { readonly command: string; readonly idempotencyKey: string }): ReyBeamCommandIdempotencyRecord<unknown> | undefined;
  put<T>(record: ReyBeamCommandIdempotencyRecord<T>): void;
  begin(input: {
    readonly command: string;
    readonly idempotencyKey: string;
    readonly fingerprint: string;
  }): ReyBeamCommandIdempotencyBeginOutcome | Promise<ReyBeamCommandIdempotencyBeginOutcome>;
  complete<T>(record: ReyBeamCommandIdempotencyRecord<T>): void | Promise<void>;
  /** Drops an IN_PROGRESS reservation when execution fails before {@link complete}. */
  abortInProgress(input: { readonly command: string; readonly idempotencyKey: string }): void | Promise<void>;
}>;

type InMemoryCommandRow =
  | Readonly<{ readonly state: 'IN_PROGRESS'; readonly fingerprint: string }>
  | Readonly<{ readonly state: 'COMPLETED'; readonly record: ReyBeamCommandIdempotencyRecord<unknown> }>;

export function createInMemoryReyBeamCommandIdempotencyStore(): ReyBeamCommandIdempotencyStore & {
  readonly size: number;
} {
  const map = new Map<string, InMemoryCommandRow>();
  const keyOf = (command: string, idempotencyKey: string) => `${command}\0${idempotencyKey}`;

  function begin(input: {
    readonly command: string;
    readonly idempotencyKey: string;
    readonly fingerprint: string;
  }): ReyBeamCommandIdempotencyBeginOutcome {
    const key = keyOf(input.command, input.idempotencyKey);
    const existing = map.get(key);
    if (existing?.state === 'COMPLETED') {
      if (existing.record.fingerprint !== input.fingerprint) {
        return Object.freeze({ kind: 'fingerprint_conflict' });
      }
      if (isReyBeamCommandIdempotencyPending(existing.record.result)) {
        return Object.freeze({ kind: 'in_progress' });
      }
      return Object.freeze({ kind: 'replay', record: existing.record });
    }
    if (existing?.state === 'IN_PROGRESS') {
      return Object.freeze({ kind: 'in_progress' });
    }
    map.set(key, Object.freeze({ state: 'IN_PROGRESS', fingerprint: input.fingerprint }));
    return Object.freeze({ kind: 'execute' });
  }

  function complete<T>(record: ReyBeamCommandIdempotencyRecord<T>): void {
    const key = keyOf(record.command, record.idempotencyKey);
    map.set(key, Object.freeze({ state: 'COMPLETED', record: record as ReyBeamCommandIdempotencyRecord<unknown> }));
  }

  function abortInProgress(input: { readonly command: string; readonly idempotencyKey: string }): void {
    const key = keyOf(input.command, input.idempotencyKey);
    const row = map.get(key);
    if (row?.state === 'IN_PROGRESS') {
      map.delete(key);
    }
  }

  return Object.freeze({
    get size() {
      return map.size;
    },
    get(input) {
      const row = map.get(keyOf(input.command, input.idempotencyKey));
      if (row?.state === 'COMPLETED') {
        return row.record;
      }
      return undefined;
    },
    put(record) {
      map.set(keyOf(record.command, record.idempotencyKey), Object.freeze({
        state: 'COMPLETED',
        record: record as ReyBeamCommandIdempotencyRecord<unknown>,
      }));
    },
    begin,
    complete,
    abortInProgress,
  });
}

export function commandRequestFingerprint(body: unknown): string {
  return JSON.stringify(body);
}