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
}>;

type InMemoryCommandRow =
  | Readonly<{ readonly state: 'IN_PROGRESS'; readonly fingerprint: string }>
  | Readonly<{ readonly state: 'COMPLETED'; readonly record: ReyBeamCommandIdempotencyRecord<unknown> }>;

export function createInMemoryReyBeamCommandIdempotencyStore(): ReyBeamCommandIdempotencyStore & {
  readonly size: number;
} {
  const map = new Map<string, InMemoryCommandRow>();
  const keyOf = (command: string, idempotencyKey: string) => `${command}\0${idempotencyKey}`;

  async function begin(input: {
    readonly command: string;
    readonly idempotencyKey: string;
    readonly fingerprint: string;
  }): Promise<ReyBeamCommandIdempotencyBeginOutcome> {
    await Promise.resolve();
    const key = keyOf(input.command, input.idempotencyKey);
    const existing = map.get(key);
    if (existing?.state === 'COMPLETED') {
      if (existing.record.fingerprint !== input.fingerprint) {
        return Object.freeze({ kind: 'fingerprint_conflict' });
      }
      return Object.freeze({ kind: 'replay', record: existing.record });
    }
    if (existing?.state === 'IN_PROGRESS') {
      return Object.freeze({ kind: 'in_progress' });
    }
    map.set(key, Object.freeze({ state: 'IN_PROGRESS', fingerprint: input.fingerprint }));
    return Object.freeze({ kind: 'execute' });
  }

  async function complete<T>(record: ReyBeamCommandIdempotencyRecord<T>): Promise<void> {
    await Promise.resolve();
    const key = keyOf(record.command, record.idempotencyKey);
    map.set(key, Object.freeze({ state: 'COMPLETED', record: record as ReyBeamCommandIdempotencyRecord<unknown> }));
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
  });
}

export function commandRequestFingerprint(body: unknown): string {
  return JSON.stringify(body);
}