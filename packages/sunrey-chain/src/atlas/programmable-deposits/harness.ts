import { FrozenClock } from '../../../../config/src/clock.ts';
import { createAtlasHarness } from '../harness.ts';
import { simulationInstitutionalAuthorizationVerifier } from './authorization.ts';
import { ProgrammableDepositGateway } from './gateway.ts';
import {
  SIM_INSTITUTIONAL_LIABILITY_REF,
  SIM_LIABILITY_VERIFIED_AT,
  SIM_USD_LIABILITY_MINOR_UNITS,
  simInstitutionalLiabilityAccountRef,
} from './fixtures.ts';
import type { LiabilityFundingEvidence } from './types.ts';

export type ProgrammableDepositHarness = {
  readonly atlas: ReturnType<typeof createAtlasHarness>;
  readonly gateway: ProgrammableDepositGateway;
  readonly vault: ReturnType<typeof createAtlasHarness>['vault'];
  readonly fundingEvidence: LiabilityFundingEvidence;
};

export function createProgrammableDepositHarness(): ProgrammableDepositHarness {
  const clock = new FrozenClock(SIM_LIABILITY_VERIFIED_AT);
  const atlas = createAtlasHarness();
  const gateway = new ProgrammableDepositGateway({
    registry: atlas.gateway.registry(),
    clock,
    vault: atlas.vault,
    authorizationVerifier: simulationInstitutionalAuthorizationVerifier(),
  });
  const ref = simInstitutionalLiabilityAccountRef();
  gateway.registerAuthorizedLiability({
    institutionId: ref.institutionId,
    currency: ref.currency,
    underlyingLiabilityRef: SIM_INSTITUTIONAL_LIABILITY_REF,
    authorizedClaimableMinorUnits: SIM_USD_LIABILITY_MINOR_UNITS,
  });
  const fundingEvidence: LiabilityFundingEvidence = Object.freeze({
    liabilityRef: SIM_INSTITUTIONAL_LIABILITY_REF,
    institutionId: ref.institutionId,
    accountId: ref.accountId,
    currency: ref.currency,
    verifiedBalanceMinorUnits: SIM_USD_LIABILITY_MINOR_UNITS,
    fundingEvidenceId: 'sim-funding-evidence-usd-100k',
    verifiedAtUtc: SIM_LIABILITY_VERIFIED_AT,
  });
  return Object.freeze({ atlas, gateway, vault: atlas.vault, fundingEvidence });
}