import type { UtcInstant } from '@solstice/domain';

import type {
  HELIOS_MD06_MULTI_ASSET_UNIVERSE_SCHEMA,
  HeliosMultiAssetExecutionVenue,
  HeliosMultiAssetSessionCalendarId,
  HeliosMultiAssetUniverseGroup,
} from './taxonomy.ts';

export type HeliosUniverseInstrumentConfig = {
  readonly instrumentId: string;
  readonly symbol: string;
  readonly group: HeliosMultiAssetUniverseGroup;
  readonly executionVenue: HeliosMultiAssetExecutionVenue;
  readonly assetClass: string;
  readonly venueMic: string;
  readonly venueDisplayName: string;
  readonly sessionCalendarId: HeliosMultiAssetSessionCalendarId;
  readonly currency: 'USD';
  readonly priceScale: number;
  readonly minimumOrderSizeUnits: bigint;
  readonly quantityScale: number;
  readonly tickSizeMinor: bigint;
  readonly tickSizeScale: number;
  /** Average daily dollar volume floor in USD minor (cents). */
  readonly liquidityFloorUsdMinor: bigint;
};

export type HeliosMultiAssetUniverseVersionRecord = {
  readonly schema: typeof HELIOS_MD06_MULTI_ASSET_UNIVERSE_SCHEMA;
  readonly universeVersion: number;
  readonly contentDigest: string;
  readonly instruments: readonly HeliosUniverseInstrumentConfig[];
  readonly publishedAt: UtcInstant;
  readonly sealedForDecisions: boolean;
  readonly decisionEvidenceRefs: readonly string[];
};

export type HeliosUniverseVersionEvidence = {
  readonly evidenceRef: string;
  readonly universeVersion: number;
  readonly contentDigest: string;
  readonly sealedAt: UtcInstant;
  readonly reason: 'FIRST_DECISION_BINDING' | 'VERSION_SUPERSEDED';
};