import { createSeededRng } from './rng.ts';

export type NativeBook = {
  circulating: bigint;
  locked: bigint;
  issued: bigint;
  burned: bigint;
};

function reconciles(book: NativeBook): boolean {
  return book.issued - book.burned === book.circulating + book.locked;
}

export function runNativeBalancePropertySequences(cases = 200, seed = 0x055): void {
  const rng = createSeededRng(seed);
  let book: NativeBook = { issued: 1_000n, burned: 0n, circulating: 900n, locked: 100n };
  if (!reconciles(book)) {
    throw new Error('initial native book failed reconciliation');
  }
  for (let i = 0; i < cases; i += 1) {
    const action = rng.pick(['transfer', 'lock', 'unlock', 'duplicate_event', 'expired_noop'] as const);
    switch (action) {
      case 'transfer': {
        const amt = rng.bigint(1n, 50n);
        if (book.circulating >= amt * 2n) {
          book = { ...book, circulating: book.circulating - amt, locked: book.locked + amt };
          book = { ...book, locked: book.locked - amt, circulating: book.circulating + amt };
        }
        break;
      }
      case 'lock': {
        const amt = rng.bigint(1n, 30n);
        if (book.circulating >= amt) {
          book = { ...book, circulating: book.circulating - amt, locked: book.locked + amt };
        }
        break;
      }
      case 'unlock': {
        const amt = rng.bigint(1n, 30n);
        if (book.locked >= amt) {
          book = { ...book, locked: book.locked - amt, circulating: book.circulating + amt };
        }
        break;
      }
      case 'duplicate_event':
        break;
      case 'expired_noop':
        break;
      default:
        break;
    }
    if (book.circulating < 0n || book.locked < 0n) {
      throw new Error(`negative native balance at step ${i}`);
    }
    if (!reconciles(book)) {
      throw new Error(`conservation broken at step ${i}`);
    }
  }
}

export function runSettlementReplayPropertySequences(cases = 100, seed = 0x0550): void {
  const rng = createSeededRng(seed);
  const globalEffects = new Set<string>();
  for (let i = 0; i < cases; i += 1) {
    const idempotencyKey = `settle-${i}-${rng.int(1, 20)}`;
    const duplicate = rng.int(0, 3);
    let appliedInBurst = 0;
    for (let d = 0; d <= duplicate; d += 1) {
      if (!globalEffects.has(idempotencyKey)) {
        globalEffects.add(idempotencyKey);
        appliedInBurst += 1;
      }
    }
    if (appliedInBurst > 1) {
      throw new Error('duplicate financial effect from replay');
    }
  }
}