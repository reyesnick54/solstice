import type { SovereignInboxId } from './types.ts';

export type NexusIdentityVerificationPort = {
  verifyOwner(input: {
    readonly ownerIdentityRef: string;
    readonly verificationToken: string;
  }): { readonly verified: boolean; readonly assurance: string };
};

export type VaultStoragePermissionPort = {
  requestVaultBackupAccess(input: {
    readonly ownerIdentityRef: string;
    readonly resourceRef: string;
    readonly purposeRef: string;
    readonly explicitUserAuthorized: boolean;
  }): { readonly decision: 'ALLOWED' | 'DENIED'; readonly reason: string };
};

export type HeliosCommunicationPermissionPort = {
  requestInboxProcessingAccess(input: {
    readonly heliosProgramRef: string;
    readonly ownerIdentityRef: string;
    readonly communicationPermissionRef: string | null;
  }): { readonly decision: 'ALLOWED' | 'DENIED'; readonly reason: string };
};

export type EconomicEvidenceRetentionPort = {
  retainEvidence(input: {
    readonly evidenceRef: string;
    readonly inboxId: SovereignInboxId;
    readonly conversationRef: string;
    readonly retentionClass: string;
  }): void;
  hasMandatoryEvidence(input: { readonly conversationRef: string }): boolean;
};