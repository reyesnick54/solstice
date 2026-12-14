export const HELIOS_VENUE_ALPACA_PAPER = 'helios.venue.alpaca_paper' as const;
export const HELIOS_VENUE_ALPACA_LIVE = 'helios.venue.alpaca_live' as const;

export type HeliosCompanyTreasuryVenueId =
  | typeof HELIOS_VENUE_ALPACA_PAPER
  | typeof HELIOS_VENUE_ALPACA_LIVE;

export const COMPANY_TREASURY_ORDER_TYPES = Object.freeze(['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'] as const);
export type CompanyTreasuryOrderType = (typeof COMPANY_TREASURY_ORDER_TYPES)[number];