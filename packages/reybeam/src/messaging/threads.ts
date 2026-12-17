import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamMessagingFlowThreadEntry, ReyBeamMoneyRequestMessage } from './types.ts';

export type ReyBeamMessagingThread = Readonly<{
  readonly conversation_id: string;
  readonly messages: readonly ReyBeamMessagingFlowThreadEntry[];
}>;

export class ReyBeamMessagingThreadStore {
  readonly #threads = new Map<string, ReyBeamMessagingFlowThreadEntry[]>();

  append(message: ReyBeamMessagingFlowThreadEntry): ReyBeamMessagingThread {
    const list = this.#threads.get(message.conversation_id) ?? [];
    list.push(Object.freeze({ ...message }));
    this.#threads.set(message.conversation_id, list);
    return this.get(message.conversation_id);
  }

  get(conversationId: string): ReyBeamMessagingThread {
    return Object.freeze({
      conversation_id: conversationId,
      messages: Object.freeze([...(this.#threads.get(conversationId) ?? [])]),
    });
  }

  recordMoneyRequest(request: ReyBeamMoneyRequestMessage, at: UtcInstant): ReyBeamMessagingThread {
    return this.append(Object.freeze({
      kind: 'REQUEST_MONEY',
      conversation_id: request.conversation_id,
      object_key: `thread:${request.conversation_id}|request:${request.request_id}`,
      at,
    }));
  }
}