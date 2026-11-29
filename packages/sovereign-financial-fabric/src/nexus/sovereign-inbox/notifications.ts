import type { ConversationRef, PrivacyPreservingNotification, SovereignInboxId } from './types.ts';

export function buildPrivacyPreservingNotification(input: {
  readonly notificationId: string;
  readonly inboxId: SovereignInboxId;
  readonly conversationRef: ConversationRef | null;
  readonly now: string;
}): PrivacyPreservingNotification {
  return Object.freeze({
    notificationId: input.notificationId,
    inboxId: input.inboxId,
    conversationRef: input.conversationRef,
    title: 'New secured message',
    body: 'Open SunRey to view your encrypted conversation.',
    createdAt: input.now,
  });
}

export function assertNotificationHasNoFinancialLeak(notification: PrivacyPreservingNotification, forbidden: readonly string[]): boolean {
  const blob = `${notification.title} ${notification.body}`.toLowerCase();
  return forbidden.every((token) => !blob.includes(token.toLowerCase()));
}