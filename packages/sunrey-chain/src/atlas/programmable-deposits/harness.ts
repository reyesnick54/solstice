import { FrozenClock } from '../../../../config/src/clock.ts';
import { EvidenceVault } from '../../../../evidence/src/vault.ts';
import { AuthorityIssuer } from '../../../../permissions/src/execution-authority.ts';
import { createAtlasHarness } from '../harness.ts';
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
  readonly authorityIssuer: AuthorityIssuer;
  readonly vault: EvidenceVault;
  readonly fundingEvidence: LiabilityFundingEvidence;
};

export function createProgrammableDepositHarness(): ProgrammableDepositHarness {
  const clock = new FrozenClock(SIM_LIABILITY_VERIFIED_AT);
  const atlas = createAtlasHarness();
  const authorityIssuer = new AuthorityIssuer('simulation-pdc-authority-seed');
  const gateway = new ProgrammableDepositGateway({
    registry: atlas.gateway.registry(),
    clock,
    vault: atlas.vault,
    authorityIssuer,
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
  return Object.freeze({ atlas, gateway, authorityIssuer, vault: atlas.vault, fundingEvidence });
}