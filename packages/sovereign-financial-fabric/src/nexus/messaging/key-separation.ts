import {
  NEXUS_FINANCIAL_KEY_PURPOSES,
  NEXUS_MESSAGING_KEY_PURPOSE,
} from './capability.ts';

export function messagingKeyPurposeIsolated(purpose: string): boolean {
  if ((NEXUS_FINANCIAL_KEY_PURPOSES as readonly string[]).includes(purpose)) {
    return false;
  }
  return purpose === NEXUS_MESSAGING_KEY_PURPOSE;
}

export function refuseFinancialKeyForMessaging(purpose: string): boolean {
  return (NEXUS_FINANCIAL_KEY_PURPOSES as readonly string[]).includes(purpose);
}