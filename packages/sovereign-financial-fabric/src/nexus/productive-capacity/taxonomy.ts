export const PRODUCTIVE_CAPACITY_OFFER_SCHEMA = 'sunrey.sff3.productive-capacity-offer.v1' as const;
export const PRODUCTIVE_CAPACITY_RESERVATION_SCHEMA =
  'sunrey.sff3.productive-capacity-reservation.v1' as const;

export const CAPACITY_SUPPLY_TIERS = [
  'THEORETICAL_INSTALLED',
  'REPORTED_OPERATING',
  'INDEPENDENTLY_VERIFIED',
  'COMMERCIALLY_AVAILABLE',
  'RESERVED',
  'DELIVERED',
] as const;

export type CapacitySupplyTier = (typeof CAPACITY_SUPPLY_TIERS)[number];

/** Tiers that may back a commercial reservation offer (excludes theoretical-only supply). */
export const RESERVABLE_SUPPLY_TIERS: readonly CapacitySupplyTier[] = Object.freeze([
  'INDEPENDENTLY_VERIFIED',
  'COMMERCIALLY_AVAILABLE',
]);

export const RESOURCE_CLASSIFICATIONS = [
  'COMPUTE_GPU',
  'COMPUTE_CPU',
  'ENERGY_GRID',
  'MANUFACTURING',
  'LOGISTICS',
  'BANDWIDTH',
  'GENERIC_PRODUCTIVE',
] as const;

export type ResourceClassification = (typeof RESOURCE_CLASSIFICATIONS)[number];

export const OFFER_STATUSES = ['DRAFT', 'ACTIVE', 'SUSPENDED', 'WITHDRAWN', 'EXPIRED'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

export const RESERVATION_STATUSES = [
  'REQUESTED',
  'PROVIDER_CONFIRMATION_PENDING',
  'PROVISIONALLY_RESERVED',
  'CONFIRMED',
  'ACTIVE',
  'PARTIALLY_CONSUMED',
  'FULFILLED',
  'RELEASED',
  'EXPIRED',
  'CANCELLED',
  'DISPUTED',
  'EXCEPTION',
] as const;

export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const TERMINAL_RESERVATION_STATUSES: readonly ReservationStatus[] = Object.freeze([
  'FULFILLED',
  'RELEASED',
  'EXPIRED',
  'CANCELLED',
]);

export const DISCOVERY_SORT_MODES = [
  'EARLIEST_AVAILABILITY',
  'LOWEST_QUALIFIED_COST',
  'HIGHEST_RELIABILITY',
  'PERFORMANCE_MATCH',
  'DIVERSIFIED_PROVIDERS',
  'PRINCIPAL_PREFERENCE',
] as const;

export type DiscoverySortMode = (typeof DISCOVERY_SORT_MODES)[number];

export const NEGOTIATION_MESSAGE_KINDS = ['OFFER', 'COUNTER', 'ACCEPT', 'REJECT', 'WITHDRAW'] as const;
export type NegotiationMessageKind = (typeof NEGOTIATION_MESSAGE_KINDS)[number];