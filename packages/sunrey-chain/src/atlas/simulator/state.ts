/**
 * In-memory institution simulation state (not canonical SunRey ledger).
 */

import { sha256Hex } from '../../../../security/src/hash.ts';
import type { InstitutionAccountRef } from '../types.ts';

export type SimulatedAccount = {
  readonly ref: InstitutionAccountRef;
  readonly accountName: string;
  readonly status: 'OPEN' | 'RESTRICTED' | 'CLOSED';
  readonly restrictions: readonly string[];
  readonly ledgerBalanceMinorUnits: bigint;
  readonly holdsMinorUnits: bigint;
};

export type SimulatedPayment = {
  readonly paymentId: string;
  readonly institutionId: string;
  readonly ref: InstitutionAccountRef;
  readonly amountMinorUnits: bigint;
  readonly status: 'ACCEPTED' | 'PENDING' | 'SETTLED' | 'REJECTED' | 'UNKNOWN';
  readonly providerStatus: string;
  readonly externalAuthorizationRef: string;
  readonly settleAtUtc: string | null;
};

export type SimulatedEvent = {
  readonly eventId: string;
  readonly ref: InstitutionAccountRef;
  readonly direction: 'CREDIT' | 'DEBIT';
  readonly amountMinorUnits: bigint;
  readonly bookingStatus: 'PENDING' | 'BOOKED' | 'REJECTED';
  readonly narrative: string;
  readonly providerTimestampUtc: string;
  readonly duplicateOfEventId?: string;
  readonly sequence: number;
};

export type InstitutionSimulationFlags = {
  readonly providerOutage: boolean;
  readonly delayedSettlement: boolean;
  readonly rejectPayments: boolean;
  readonly emitDuplicateEvents: boolean;
  readonly outOfOrderNotifications: boolean;
};

export class InstitutionSimulationState {
  readonly institutionId: string;
  readonly accounts = new Map<string, SimulatedAccount>();
  readonly events: SimulatedEvent[] = [];
  readonly payments = new Map<string, SimulatedPayment>();
  readonly reservations = new Map<string, { readonly amountMinorUnits: bigint; readonly status: 'HELD' | 'RELEASED' | 'EXPIRED' | 'REJECTED' }>();
  flags: InstitutionSimulationFlags = {
    providerOutage: false,
    delayedSettlement: false,
    rejectPayments: false,
    emitDuplicateEvents: false,
    outOfOrderNotifications: false,
  };
  #eventSequence = 0;

  constructor(institutionId: string) {
    this.institutionId = institutionId;
  }

  accountKey(ref: InstitutionAccountRef): string {
    return `${ref.institutionId}:${ref.accountId}:${ref.currency}`;
  }

  addAccount(account: SimulatedAccount): void {
    this.accounts.set(this.accountKey(account.ref), account);
  }

  getAccount(ref: InstitutionAccountRef): SimulatedAccount | null {
    if (ref.institutionId !== this.institutionId) {
      return null;
    }
    return this.accounts.get(this.accountKey(ref)) ?? null;
  }

  appendEvent(event: Omit<SimulatedEvent, 'eventId' | 'sequence'>): SimulatedEvent {
    this.#eventSequence += 1;
    const eventId = sha256Hex(`${this.institutionId}:${this.#eventSequence}:${event.narrative}`).slice(0, 24);
    const row: SimulatedEvent = Object.freeze({
      ...event,
      eventId,
      sequence: this.#eventSequence,
    });
    this.events.push(row);
    if (this.flags.emitDuplicateEvents) {
      this.events.push(
        Object.freeze({
          ...row,
          eventId: `${eventId}-dup`,
          duplicateOfEventId: eventId,
        }),
      );
    }
    return row;
  }

  orderedEvents(): readonly SimulatedEvent[] {
    const copy = [...this.events];
    if (this.flags.outOfOrderNotifications && copy.length > 1) {
      const last = copy.pop();
      if (last) {
        copy.unshift(last);
      }
    }
    return Object.freeze(copy);
  }
}