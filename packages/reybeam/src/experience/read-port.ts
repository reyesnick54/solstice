import type {
  ReyBeamDeliveryReceiptReadView,
  ReyBeamMailboxReadView,
  ReyBeamMoneyRequestInboxView,
  ReyBeamOfflineReserveWalletView,
  ReyBeamThreadReadView,
  ReyBeamThreadSummaryView,
} from './types.ts';

/** Read-only experience projection. Mutations stay in messaging/settlement flows. */
export type ReyBeamExperienceReadPort = Readonly<{
  ensureSimulationIdentity(identityRef: string): void;
  getOfflineReserveWalletStatus(identityRef: string): ReyBeamOfflineReserveWalletView | null;
  getMailbox(identityRef: string): ReyBeamMailboxReadView | null;
  listThreads(identityRef: string): readonly ReyBeamThreadSummaryView[];
  getThread(identityRef: string, conversationId: string): ReyBeamThreadReadView | null;
  getDeliveryState(identityRef: string, objectKey: string): ReyBeamDeliveryReceiptReadView | null;
  getMoneyRequestInbox(identityRef: string): ReyBeamMoneyRequestInboxView | null;
}>;