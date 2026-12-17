import type { MutableReyBeamIdentityMailbox } from '../messaging/mailbox.ts';
import type { InMemoryReyBeamDedupSnapshot } from '../durable/dedup.ts';
import type { ReyBeamMailboxMessageRecord } from '../messaging/mailbox.ts';
import type { InMemoryReyBeamDedupStore } from '../durable/dedup.ts';

export type ReyBeamMailboxSnapshot = Readonly<{
  readonly identity_ref: string;
  readonly dedup: InMemoryReyBeamDedupSnapshot;
  readonly inbound: readonly ReyBeamMailboxMessageRecord[];
  readonly outbound: readonly ReyBeamMailboxMessageRecord[];
}>;

export function exportIdentityMailboxSnapshot(
  mailbox: MutableReyBeamIdentityMailbox,
): ReyBeamMailboxSnapshot {
  const dedup = mailbox.dedup as InMemoryReyBeamDedupStore;
  if (typeof dedup.snapshot !== 'function') {
    throw new Error('mailbox backup requires in-memory dedup store');
  }
  return Object.freeze({
    identity_ref: mailbox.identity_ref,
    dedup: dedup.snapshot(),
    inbound: Object.freeze([...mailbox.inbound]),
    outbound: Object.freeze([...mailbox.outbound]),
  });
}

export function importIdentityMailboxSnapshot(
  mailbox: MutableReyBeamIdentityMailbox,
  snapshot: ReyBeamMailboxSnapshot,
): void {
  if (mailbox.identity_ref !== snapshot.identity_ref) {
    throw new TypeError('mailbox identity_ref does not match snapshot');
  }
  const dedup = mailbox.dedup as InMemoryReyBeamDedupStore;
  if (typeof dedup.restore !== 'function') {
    throw new Error('mailbox restore requires in-memory dedup store');
  }
  dedup.restore(snapshot.dedup);
  mailbox.inbound.length = 0;
  mailbox.outbound.length = 0;
  for (const row of snapshot.inbound) {
    mailbox.inbound.push(row);
  }
  for (const row of snapshot.outbound) {
    mailbox.outbound.push(row);
  }
}