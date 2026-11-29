import type { UtcInstant } from '@solstice/domain';

export type AuthorizedCommerceMemoryEntry = {
  readonly taskId: string;
  readonly commercialContextRef: string;
  readonly summaryUtf8: string;
  readonly retainedAt: UtcInstant;
};

export class AuthorizedNegotiationMemoryStore {
  private readonly entries = new Map<string, AuthorizedCommerceMemoryEntry[]>();

  retain(entry: AuthorizedCommerceMemoryEntry): void {
    const list = this.entries.get(entry.taskId) ?? [];
    list.push(entry);
    this.entries.set(entry.taskId, list);
  }

  listForTask(taskId: string): readonly AuthorizedCommerceMemoryEntry[] {
    return Object.freeze([...(this.entries.get(taskId) ?? [])]);
  }

  /** Private customer conversations are never auto-merged into commercial memory. */
  rejectUnrelatedConversation(taskId: string, conversationKind: string): boolean {
    return conversationKind !== 'AUTHORIZED_COMMERCIAL';
  }
}