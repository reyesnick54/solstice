import { sha256Hex } from '../../../security/src/hash.ts';

import type { ScreeningHit, ScreeningPort, ScreeningSubject } from '../screening.ts';

export type TransactionMonitoringEvidence = {
  readonly monitoringRef: string;
  readonly alertRaised: boolean;
  readonly velocityWithinLimit: boolean;
};

export type SourceOfFundsEvidence = {
  readonly sourceOfFundsRef: string;
  readonly declaredPurpose: string;
  readonly attestationLevel: 'SELF_DECLARED' | 'DOCUMENTED' | 'VERIFIED_INSTITUTIONAL';
};

export type TravelRuleEvidence = {
  readonly travelRuleRef: string;
  readonly ivmsPayloadSealed: boolean;
  readonly originatorPresent: boolean;
  readonly beneficiaryPresent: boolean;
};

export type ExternalFundingComplianceBundle = {
  readonly screening: ScreeningHit;
  readonly transactionMonitoring: TransactionMonitoringEvidence;
  readonly sourceOfFunds: SourceOfFundsEvidence;
  readonly travelRule: TravelRuleEvidence | null;
  readonly bundleRef: string;
  readonly compliant: boolean;
};

export type ExternalFundingComplianceInput = {
  readonly fundingId: string;
  readonly screeningSubject: ScreeningSubject;
  readonly declaredPurpose: string;
  readonly amountMinor: bigint;
  readonly crossBorder: boolean;
  readonly travelRuleRequired: boolean;
};

export function evaluateExternalFundingCompliance(
  screening: ScreeningPort,
  input: ExternalFundingComplianceInput,
): ExternalFundingComplianceBundle {
  const hit = screening.screen(input.screeningSubject);
  const velocityWithinLimit = input.amountMinor <= 500_000_00n;
  const monitoring: TransactionMonitoringEvidence = Object.freeze({
    monitoringRef: `tm_${sha256Hex(input.fundingId).slice(0, 16)}`,
    alertRaised: hit.fraudHold || !velocityWithinLimit,
    velocityWithinLimit,
  });
  const sof: SourceOfFundsEvidence = Object.freeze({
    sourceOfFundsRef: `sof_${sha256Hex(`${input.fundingId}|${input.declaredPurpose}`).slice(0, 16)}`,
    declaredPurpose: input.declaredPurpose,
    attestationLevel: input.amountMinor > 50_000_00n ? 'DOCUMENTED' : 'SELF_DECLARED',
  });
  const travelRule: TravelRuleEvidence | null = input.travelRuleRequired
    ? Object.freeze({
        travelRuleRef: `tr_${sha256Hex(input.fundingId).slice(0, 16)}`,
        ivmsPayloadSealed: true,
        originatorPresent: true,
        beneficiaryPresent: input.crossBorder,
      })
    : null;
  const compliant =
    !hit.sanctionsHit &&
    !hit.fraudHold &&
    velocityWithinLimit &&
    (travelRule === null || (travelRule.originatorPresent && travelRule.beneficiaryPresent));
  const bundleRef = sha256Hex(
  `${input.fundingId}|${hit.screeningRef}|${monitoring.monitoringRef}|${sof.sourceOfFundsRef}`,
  ).slice(0, 32);
  return Object.freeze({
    screening: hit,
    transactionMonitoring: monitoring,
    sourceOfFunds: sof,
    travelRule,
    bundleRef,
    compliant,
  });
}