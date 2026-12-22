import type { WithoutI1ForbiddenFieldNames } from '@solstice/sunrey-chain/skyrey/emission';

import {
  CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS,
  type CivicThirdPartyChallengeBondMinorUnits,
} from './params.ts';

type CivicMeasureMinor = bigint & { readonly __brand: 'CivicMeasureMinor' };

function _bondNeverTypedFromMeasure(): void {
  const measure = 99n as CivicMeasureMinor;
  // @ts-expect-error CIP I1 — challenge bond is a fixed parameter, not a measure output
  const _illegal: CivicThirdPartyChallengeBondMinorUnits = measure;
  const _legal: CivicThirdPartyChallengeBondMinorUnits = CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS;
  void _legal;
}

type BondConfig = WithoutI1ForbiddenFieldNames<{
  readonly bondMinorUnits: CivicThirdPartyChallengeBondMinorUnits;
}>;

const _config: BondConfig = Object.freeze({
  bondMinorUnits: CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS,
});

void _bondNeverTypedFromMeasure;
void _config;