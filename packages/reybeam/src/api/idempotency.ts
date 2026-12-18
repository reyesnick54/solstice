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

export type ReyBeamCommandIdempotencyStore = Readonly<{
  get(input: { readonly command: string; readonly idempotencyKey: string }): ReyBeamCommandIdempotencyRecord<unknown> | undefined;
  put<T>(record: ReyBeamCommandIdempotencyRecord<T>): void;
}>;

export function createInMemoryReyBeamCommandIdempotencyStore(): ReyBeamCommandIdempotencyStore & {
  readonly size: number;
} {
  const map = new Map<string, ReyBeamCommandIdempotencyRecord<unknown>>();
  const keyOf = (command: string, idempotencyKey: string) => `${command}\0${idempotencyKey}`;
  return Object.freeze({
    get size() {
      return map.size;
    },
    get(input) {
      return map.get(keyOf(input.command, input.idempotencyKey));
    },
    put(record) {
      map.set(keyOf(record.command, record.idempotencyKey), record as ReyBeamCommandIdempotencyRecord<unknown>);
    },
  });
}

export function commandRequestFingerprint(body: unknown): string {
  return JSON.stringify(body);
}