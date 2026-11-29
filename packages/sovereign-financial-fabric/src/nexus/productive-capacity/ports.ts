import type { ProviderConfirmation, ProviderConfirmationPort } from './types.ts';

export class SimulatedProviderConfirmationPort implements ProviderConfirmationPort {
  private readonly withdrawnOffers = new Set<string>();
  private readonly failAuthentication = new Set<string>();

  withdrawOffer(offerId: string): void {
    this.withdrawnOffers.add(offerId);
  }

  denyAuthenticationForOffer(offerId: string): void {
    this.failAuthentication.add(offerId);
  }

  async requestConfirmation(input: {
    readonly offerId: string;
    readonly quantity: string;
    readonly principalRef: string;
    readonly reservationId: string;
  }): Promise<ProviderConfirmation> {
    if (this.withdrawnOffers.has(input.offerId)) {
      return Object.freeze({
        confirmationRef: `unconfirmed_${input.reservationId}`,
        offerId: input.offerId,
        reservedQuantity: input.quantity,
        authenticated: false,
        providerOperatorRef: 'withdrawn',
        confirmedAt: new Date().toISOString(),
      });
    }
    const authenticated = !this.failAuthentication.has(input.offerId);
    return Object.freeze({
      confirmationRef: `pconf_${input.reservationId}`,
      offerId: input.offerId,
      reservedQuantity: input.quantity,
      authenticated,
      providerOperatorRef: `operator:${input.offerId}`,
      confirmedAt: new Date().toISOString(),
    });
  }
}