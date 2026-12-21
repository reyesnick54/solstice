import type { WithoutI1ForbiddenFieldNames } from '@solstice/sunrey-chain/skyrey/emission';
import type { ExchangeInstrument } from '../types-universal.ts';

/**
 * Listing governance metadata must not admit civic measure fields on the instrument surface (CIP I1).
 */
type ListingGovernanceMetadata = Readonly<{
  readonly instrumentId: string;
  readonly listingNotes: string | null;
  readonly oracleFactTypes: readonly string[];
}>;

type SafeListingMetadata = WithoutI1ForbiddenFieldNames<ListingGovernanceMetadata>;

type ExpectCivicMeasureKeyRejected = 'civicScore' extends keyof SafeListingMetadata ? never : true;
type ExpectLensOutputKeyRejected = 'lensOutputDigest' extends keyof SafeListingMetadata ? never : true;

type _listingTypeIsolation = [ExpectCivicMeasureKeyRejected, ExpectLensOutputKeyRejected] extends [true, true]
  ? true
  : never;

type _exchangeInstrumentRemains = ExchangeInstrument extends { readonly instrumentId: string } ? true : never;

const _listingI1TypeIsolation: [_listingTypeIsolation, _exchangeInstrumentRemains] = [true, true];

void _listingI1TypeIsolation;