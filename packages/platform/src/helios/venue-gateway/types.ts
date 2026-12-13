import type {
  ProviderCancelResult,
  ProviderFillEvent,
  ProviderSubmitRequest,
  ProviderSubmitResult,
} from '../order-lifecycle/provider-port.ts';
import type { HeliosProviderOutcomeKind } from '../order-lifecycle/taxonomy.ts';

/**
 * What the venue says about one HELIOS operation.
 * ABSENT means the venue answered and has no such order; UNREACHABLE means we
 * could not find out. Only ABSENT may ever resolve an ambiguous submit.
 */
export type VenueOrderSnapshot =
  | {
      readonly kind: 'FOUND';
      readonly providerOrderId: string;
      readonly status: HeliosProviderOutcomeKind;
      readonly requestedQuantityUnits: string;
      readonly filledQuantityUnits: string;
      readonly fills: readonly ProviderFillEvent[];
      readonly evidenceRef: string;
    }
  | { readonly kind: 'ABSENT'; readonly evidenceRef: string }
  | { readonly kind: 'UNREACHABLE'; readonly message: string };

export type VenueBalance = {
  /** Venue asset code, e.g. ZUSD, XXBT. */
  readonly asset: string;
  /** Balance as an exact decimal string, as the venue reported it. */
  readonly amount: string;
};

export type VenueQuote = {
  readonly instrumentId: string;
  readonly bidMinorUnits: bigint;
  readonly askMinorUnits: bigint;
  readonly lastMinorUnits: bigint;
  /** When SunRey received the quote (Kraken's ticker carries no timestamp). */
  readonly observedAt: string;
};

/**
 * Asynchronous venue connection used by the HELIOS order pump.
 * The synchronous HeliosProviderOrderPort is fed from this through the outbox.
 */
export interface HeliosVenueOrderGateway {
  readonly venueId: string;
  submit(request: ProviderSubmitRequest): Promise<ProviderSubmitResult>;
  queryByOperation(externalOperationId: string): Promise<VenueOrderSnapshot>;
  cancel(externalOperationId: string): Promise<ProviderCancelResult>;
  quote(instrumentId: string): Promise<VenueQuote | { readonly error: string }>;
  balances(): Promise<readonly VenueBalance[] | { readonly error: string }>;
}
