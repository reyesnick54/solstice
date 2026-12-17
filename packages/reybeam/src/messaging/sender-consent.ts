export type ReyBeamApprovedSenderRegistry = Readonly<{
  readonly approved_sender_refs: ReadonlySet<string>;
}>;

export const REYBEAM_SENDER_CONSENT_REJECTION = 'UNAPPROVED_SENDER' as const;

export type ReyBeamSenderConsentOutcome =
  | Readonly<{ readonly disposition: 'deliver' }>
  | Readonly<{ readonly disposition: 'reject'; readonly reason: typeof REYBEAM_SENDER_CONSENT_REJECTION }>;

export function createApprovedSenderRegistry(senderRefs: readonly string[]): ReyBeamApprovedSenderRegistry {
  return Object.freeze({
    approved_sender_refs: new Set(senderRefs),
  });
}

/**
 * Recipients deliver only from participating senders they have explicitly approved.
 */
export function evaluateApprovedSenderConsent(
  senderRef: string,
  registry: ReyBeamApprovedSenderRegistry,
): ReyBeamSenderConsentOutcome {
  if (!registry.approved_sender_refs.has(senderRef)) {
    return Object.freeze({ disposition: 'reject', reason: REYBEAM_SENDER_CONSENT_REJECTION });
  }
  return Object.freeze({ disposition: 'deliver' });
}