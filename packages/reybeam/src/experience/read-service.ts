import type { UtcInstant } from '@solstice/domain';

import { listMailboxMessages } from '../messaging/mailbox.ts';
import type { ReyBeamIdentityMailbox } from '../messaging/mailbox.ts';
import type { ReyBeamMessagingThreadStore } from '../messaging/threads.ts';
import type { ReyBeamExperienceReadPort } from './read-port.ts';
import {
  seedReyBeamExperienceSimulation,
  type ReyBeamExperienceSimulationSeed,
} from './simulation-seed.ts';
import type {
  ReyBeamDeliveryReceiptReadView,
  ReyBeamMailboxMessageSummaryView,
  ReyBeamMailboxReadView,
  ReyBeamMoneyRequestInboxView,
  ReyBeamOfflineReserveWalletView,
  ReyBeamThreadReadView,
  ReyBeamThreadSummaryView,
} from './types.ts';
import { REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION } from './types.ts';

type IdentityState = Readonly<{
  readonly mailbox: ReyBeamIdentityMailbox;
  readonly threads: ReyBeamMessagingThreadStore;
  readonly wallet: ReyBeamOfflineReserveWalletView;
  readonly deliveryByObjectKey: ReadonlyMap<string, ReyBeamDeliveryReceiptReadView>;
  readonly moneyRequestInbox: ReyBeamMoneyRequestInboxView['items'];
}>;

function mailboxSummaryFromState(mailbox: ReyBeamIdentityMailbox): ReyBeamMailboxReadView {
  const inbound = listMailboxMessages(mailbox, 'inbound');
  const outbound = listMailboxMessages(mailbox, 'outbound');
  const summarize = (
    direction: 'inbound' | 'outbound',
  ): ReyBeamMailboxMessageSummaryView[] =>
    (direction === 'inbound' ? inbound : outbound).map((row) =>
      Object.freeze({
        direction: row.direction,
        object_id: row.object.objectId,
        conversation_id: row.object.conversationId,
        envelope_digest: row.object.applicationAuthentication.authenticationDigest,
        stored_at: row.stored_at,
        sealed_payload_hash: row.object.sealedPayloadHash,
      }),
    );
  return Object.freeze({
    contract_version: REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION,
    identity_ref: mailbox.identity_ref,
    inbound_count: inbound.length,
    outbound_count: outbound.length,
    messages: Object.freeze([...summarize('inbound'), ...summarize('outbound')]),
  });
}

function lastActivityAt(entries: readonly { readonly at: UtcInstant }[]): UtcInstant | null {
  if (entries.length === 0) {
    return null;
  }
  return entries[entries.length - 1]!.at;
}

function stateFromSeed(seed: ReyBeamExperienceSimulationSeed): IdentityState {
  return Object.freeze({
    mailbox: Object.freeze({
      identity_ref: seed.mailbox.identity_ref,
      dedup: seed.mailbox.dedup,
      inbound: Object.freeze([...seed.mailbox.inbound]),
      outbound: Object.freeze([...seed.mailbox.outbound]),
    }),
    threads: seed.threads,
    wallet: seed.wallet,
    deliveryByObjectKey: seed.deliveryByObjectKey,
    moneyRequestInbox: seed.moneyRequestInbox,
  });
}

export class ReyBeamExperienceReadService implements ReyBeamExperienceReadPort {
  readonly #byIdentity = new Map<string, IdentityState>();

  ensureSimulationIdentity(identityRef: string): void {
    if (this.#byIdentity.has(identityRef)) {
      return;
    }
    this.#byIdentity.set(identityRef, stateFromSeed(seedReyBeamExperienceSimulation(identityRef)));
  }

  getOfflineReserveWalletStatus(identityRef: string): ReyBeamOfflineReserveWalletView | null {
    const state = this.#byIdentity.get(identityRef);
    return state?.wallet ?? null;
  }

  getMailbox(identityRef: string): ReyBeamMailboxReadView | null {
    const state = this.#byIdentity.get(identityRef);
    if (!state) {
      return null;
    }
    return mailboxSummaryFromState(state.mailbox);
  }

  listThreads(identityRef: string): readonly ReyBeamThreadSummaryView[] {
    const state = this.#byIdentity.get(identityRef);
    if (!state) {
      return Object.freeze([]);
    }
    const summaries: ReyBeamThreadSummaryView[] = [];
    for (const conversationId of collectConversationIds(state)) {
      const thread = state.threads.get(conversationId);
      summaries.push(
        Object.freeze({
          conversation_id: conversationId,
          message_count: thread.messages.length,
          last_activity_at: lastActivityAt(thread.messages),
        }),
      );
    }
    return Object.freeze(summaries);
  }

  getThread(identityRef: string, conversationId: string): ReyBeamThreadReadView | null {
    const state = this.#byIdentity.get(identityRef);
    if (!state) {
      return null;
    }
    const thread = state.threads.get(conversationId);
    if (thread.messages.length === 0) {
      return null;
    }
    return Object.freeze({
      contract_version: REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION,
      identity_ref: identityRef,
      conversation_id: conversationId,
      entries: Object.freeze(
        thread.messages.map((entry) =>
          Object.freeze({
            kind: entry.kind,
            conversation_id: entry.conversation_id,
            object_key: entry.object_key,
            at: entry.at,
          }),
        ),
      ),
    });
  }

  getDeliveryState(identityRef: string, objectKey: string): ReyBeamDeliveryReceiptReadView | null {
    const state = this.#byIdentity.get(identityRef);
    if (!state) {
      return null;
    }
    const view = state.deliveryByObjectKey.get(objectKey);
    if (!view) {
      return null;
    }
    return view.identity_ref === identityRef ? view : null;
  }

  getMoneyRequestInbox(identityRef: string): ReyBeamMoneyRequestInboxView | null {
    const state = this.#byIdentity.get(identityRef);
    if (!state) {
      return null;
    }
    return Object.freeze({
      contract_version: REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION,
      identity_ref: identityRef,
      items: state.moneyRequestInbox,
    });
  }
}

function collectConversationIds(state: IdentityState): readonly string[] {
  const ids = new Set<string>();
  for (const row of state.mailbox.inbound) {
    ids.add(row.object.conversationId);
  }
  for (const row of state.mailbox.outbound) {
    ids.add(row.object.conversationId);
  }
  for (const item of state.moneyRequestInbox) {
    ids.add(item.conversation_id);
  }
  return Object.freeze([...ids]);
}

let defaultExperienceReadService: ReyBeamExperienceReadService | null = null;

export function reybeamExperienceReadService(): ReyBeamExperienceReadService {
  if (defaultExperienceReadService === null) {
    defaultExperienceReadService = new ReyBeamExperienceReadService();
  }
  return defaultExperienceReadService;
}

/** Maps platform user ids to ReyBeam identity refs for simulation reads. */
export function reybeamIdentityRefForPlatformUser(userId: string): string {
  const trimmed = userId.trim();
  if (trimmed.startsWith('hin:') || trimmed.startsWith('identity:')) {
    return trimmed;
  }
  return `hin:${trimmed}.offline.v0`;
}