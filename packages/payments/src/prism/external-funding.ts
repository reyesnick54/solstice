import { evaluateDepositMintGuard } from '@solstice/sunrey-chain/closed-native-economy';

import { evaluatePrismProviderSettlement } from './boundary.ts';
import type { AssetAdmissionDecision } from './firewall-types.ts';
import { evaluateAssetAdmissionFirewall } from './firewall.ts';

export type ExternalFundingAdmissionInput = {
  readonly nowUtc: string;
  readonly issuerIdentity: string;
  readonly externalNetwork: string;
  readonly contractIdentifier: string | null;
  readonly providerIdentity: string;
  readonly providerAuthenticated: boolean;
  readonly complianceVerified: boolean;
  readonly externalFinalityConfirmed: boolean;
  readonly fiatConversionOrSettlementObligationConfirmed: boolean;
  readonly confirmationId: string;
  readonly evidenceExpiresAtUtc: string;
  readonly staleEvidence?: boolean;
  readonly nativeAssetId?: 'SUNREY_COIN' | 'MOONREY_COIN';
};

export type ExternalFundingAdmissionResult =
  | {
      readonly eligibleFiatFunding: true;
      readonly mintsNative: false;
      readonly admission: AssetAdmissionDecision;
    }
  | {
      readonly eligibleFiatFunding: false;
      readonly mintsNative: false;
      readonly code:
        | 'PROVIDER_AUTH_REQUIRED'
        | 'COMPLIANCE_REQUIRED'
        | 'FINALITY_REQUIRED'
        | 'SETTLEMENT_OBLIGATION_REQUIRED'
        | 'STALE_EVIDENCE'
        | 'PRISM_DENIED'
        | 'DEPOSIT_MINT_FORBIDDEN';
      readonly admission: AssetAdmissionDecision;
    };

export function evaluateExternalFundingAdmission(input: ExternalFundingAdmissionInput): ExternalFundingAdmissionResult {
  if (input.staleEvidence || input.nowUtc > input.evidenceExpiresAtUtc) {
    const staleAdmission = evaluateAssetAdmissionFirewall({
      nowUtc: input.nowUtc,
      subsystem: 'EXTERNAL_DEPOSIT',
      action: 'EXTERNAL_STABLECOIN_FUNDING',
      identity: {
        issuerId: input.issuerIdentity,
        externalNetwork: input.externalNetwork,
        contractIdentifier: input.contractIdentifier,
        providerReference: input.providerIdentity,
      },
      providerReference: input.providerIdentity,
    });
    return deny(input, 'STALE_EVIDENCE', staleAdmission);
  }

  const baseAdmission = evaluateAssetAdmissionFirewall({
    nowUtc: input.nowUtc,
    subsystem: 'SETTLEMENT_INSTRUMENT',
    action: 'SELECT_SETTLEMENT_INSTRUMENT',
    settlementConfirmationId: input.confirmationId,
    identity: {
      issuerId: input.issuerIdentity,
      externalNetwork: input.externalNetwork,
      contractIdentifier: input.contractIdentifier,
      providerReference: input.providerIdentity,
    },
    providerReference: input.providerIdentity,
  });

  if (baseAdmission.authorizationStatus !== 'AUTHORIZED') {
    return {
      eligibleFiatFunding: false,
      mintsNative: false,
      code: 'PRISM_DENIED',
      admission: baseAdmission,
    };
  }

  if (!input.providerAuthenticated) {
    return deny(input, 'PROVIDER_AUTH_REQUIRED', baseAdmission);
  }
  if (!input.complianceVerified) {
    return deny(input, 'COMPLIANCE_REQUIRED', baseAdmission);
  }
  if (!input.externalFinalityConfirmed) {
    return deny(input, 'FINALITY_REQUIRED', baseAdmission);
  }
  if (!input.fiatConversionOrSettlementObligationConfirmed) {
    return deny(input, 'SETTLEMENT_OBLIGATION_REQUIRED', baseAdmission);
  }
  const prism = evaluatePrismProviderSettlement({
    issuerIdentity: input.issuerIdentity,
    externalNetwork: input.externalNetwork,
    contractIdentifier: input.contractIdentifier,
    providerIdentity: input.providerIdentity,
    transactionType: 'STABLECOIN_INBOUND_PROVIDER',
    confirmationId: input.confirmationId,
  });
  if (!prism.ok) {
    return {
      eligibleFiatFunding: false,
      mintsNative: false,
      code: 'PRISM_DENIED',
      admission: baseAdmission,
    };
  }

  if (input.nativeAssetId) {
    const mintGuard = evaluateDepositMintGuard({
      source: 'STABLECOIN_DEPOSIT',
      nativeAssetId: input.nativeAssetId,
      confirmationId: input.confirmationId,
    });
    if (mintGuard.mayMintNative) {
      return deny(input, 'DEPOSIT_MINT_FORBIDDEN', baseAdmission);
    }
  }

  return Object.freeze({
    eligibleFiatFunding: true,
    mintsNative: false,
    admission: baseAdmission,
  });
}

function deny(
  _input: ExternalFundingAdmissionInput,
  code:
    | 'PROVIDER_AUTH_REQUIRED'
    | 'COMPLIANCE_REQUIRED'
    | 'FINALITY_REQUIRED'
    | 'SETTLEMENT_OBLIGATION_REQUIRED'
    | 'STALE_EVIDENCE'
    | 'DEPOSIT_MINT_FORBIDDEN',
  admission: AssetAdmissionDecision,
): ExternalFundingAdmissionResult {
  return Object.freeze({
    eligibleFiatFunding: false,
    mintsNative: false,
    code,
    admission,
  });
}