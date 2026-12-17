/**
 * Participating-party consent for ReyBeam messaging (Wave 4).
 * Money requests and payments are allowed only between approved contacts.
 */

export type ReyBeamMessagingContactApproval = Readonly<{
  readonly owner_identity_ref: string;
  readonly approved_peer_identity_refs: ReadonlySet<string>;
  /** Sovereign cell / data residency partition for this owner. */
  readonly operating_partition: string;
}>;

export class ReyBeamMessagingConsentRegistry {
  readonly #approvals = new Map<string, ReyBeamMessagingContactApproval>();

  register(approval: ReyBeamMessagingContactApproval): void {
    this.#approvals.set(approval.owner_identity_ref, Object.freeze({
      ...approval,
      approved_peer_identity_refs: new Set(approval.approved_peer_identity_refs),
    }));
  }

  operatingPartition(identityRef: string): string | null {
    return this.#approvals.get(identityRef)?.operating_partition ?? null;
  }

  /**
   * Returns whether {@link requestorIdentityRef} may send a money request to {@link recipientIdentityRef}.
   * The recipient must have approved the requestor as a sender.
   */
  maySendMoneyRequest(input: {
    readonly requestor_identity_ref: string;
    readonly recipient_identity_ref: string;
  }): boolean {
    const recipient = this.#approvals.get(input.recipient_identity_ref);
    if (!recipient) {
      return false;
    }
    return recipient.approved_peer_identity_refs.has(input.requestor_identity_ref);
  }

  /**
   * Returns whether {@link requestorIdentityRef} may request payment from {@link payerIdentityRef}.
   * The payer must have approved the requestor (receiver) to initiate requests.
   */
  mayRequestMoneyFromPayer(input: {
    readonly requestor_identity_ref: string;
    readonly payer_identity_ref: string;
  }): boolean {
    return this.maySendMoneyRequest({
      requestor_identity_ref: input.requestor_identity_ref,
      recipient_identity_ref: input.payer_identity_ref,
    });
  }

  assertResidency(input: {
    readonly recipient_identity_ref: string;
    readonly delivery_partition: string;
  }):
    | Readonly<{ readonly ok: true }>
    | Readonly<{ readonly ok: false; readonly code: 'RESIDENCY_VIOLATION'; readonly message: string }> {
    const partition = this.operatingPartition(input.recipient_identity_ref);
    if (partition === null) {
      return Object.freeze({
        ok: false,
        code: 'RESIDENCY_VIOLATION',
        message: 'unknown recipient identity',
      });
    }
    if (partition !== input.delivery_partition) {
      return Object.freeze({
        ok: false,
        code: 'RESIDENCY_VIOLATION',
        message: `delivery partition ${input.delivery_partition} does not match residency ${partition}`,
      });
    }
    return Object.freeze({ ok: true });
  }
}