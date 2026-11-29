import { asUtcInstant } from '../../../domain/src/time.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import type { CurrencyCode } from '../../../domain/src/currency.ts';
import { Money } from '../../../money/src/money.ts';

import { evaluateExternalFundingAdmission } from '../prism/external-funding.ts';
import { SimulationScreeningAdapter } from '../screening.ts';

import type { ExternalStablecoinSettlementAdapter } from './adapter-port.ts';
import {
  approvedSettlementInstrumentRegistry,
  findApprovedInstrument,
  instrumentUsable,
} from './instrument-config.ts';
import { evaluateExternalFundingCompliance } from './compliance-integration.ts';
import { advanceLifecycle, eligibleFiatFundingStage } from './lifecycle.ts';
import { evaluateInstrumentRiskRestrictions } from './risk-monitor.ts';
import type { ExternalFundingRecord } from './types.ts';

export type CreditAttemptResult =
  | {
      readonly credited: true;
      readonly funding: ExternalFundingRecord;
      readonly eligibleFiatFunding: true;
      readonly duplicate: boolean;
    }
  | {
      readonly credited: false;
      readonly funding: ExternalFundingRecord;
      readonly eligibleFiatFunding: false;
      readonly code: string;
      readonly duplicate?: false;
    }
  | {
      readonly credited: boolean;
      readonly funding: ExternalFundingRecord;
      readonly eligibleFiatFunding: boolean;
      readonly duplicate: true;
    };

export class ExternalFundingCoordinator {
  private readonly funds = new Map<string, ExternalFundingRecord>();
  private readonly creditByIdempotency = new Map<string, string>();
  private readonly screening = new SimulationScreeningAdapter();
  private readonly adapter: ExternalStablecoinSettlementAdapter;
  private readonly now: () => UtcInstant;

  constructor(adapter: ExternalStablecoinSettlementAdapter, now: () => UtcInstant) {
    this.adapter = adapter;
    this.now = now;
  }

  createFunding(input: {
    readonly fundingId: string;
    readonly principalRef: string;
    readonly instrumentKey: string;
    readonly fiatCurrency: CurrencyCode;
    readonly idempotencyKey: string;
  }): ExternalFundingRecord {
    const existingCredit = this.creditByIdempotency.get(input.idempotencyKey);
    if (existingCredit) {
      const prior = this.funds.get(existingCredit);
      if (prior) {
        return prior;
      }
    }
    const instrument = findApprovedInstrument(approvedSettlementInstrumentRegistry(), input.instrumentKey);
    if (!instrument) {
      return this.persist({
        fundingId: input.fundingId,
        principalRef: input.principalRef,
        providerId: this.adapter.providerId,
        instrumentKey: input.instrumentKey,
        externalTransactionRef: null,
        externalAmountMinor: 0n,
        externalTokenDenomination: 'UNKNOWN',
        confirmedFiatMinor: null,
        fiatCurrency: input.fiatCurrency,
        feesMinor: 0n,
        sourceVerificationRef: null,
        complianceEvidenceRef: null,
        externalFinalityEvidenceRef: null,
        fiatSettlementEvidenceRef: null,
        reconciliationStatus: 'EXCEPTION',
        lifecycleStage: 'REJECTED',
        providerAuthenticated: false,
        createdAt: this.now(),
        updatedAt: this.now(),
      });
    }
    return this.persist({
      fundingId: input.fundingId,
      principalRef: input.principalRef,
      providerId: instrument.supportedProviderId,
      instrumentKey: instrument.instrumentKey,
      externalTransactionRef: null,
      externalAmountMinor: 0n,
      externalTokenDenomination: instrument.tokenDenomination,
      confirmedFiatMinor: null,
      fiatCurrency: input.fiatCurrency,
      feesMinor: 0n,
      sourceVerificationRef: null,
      complianceEvidenceRef: null,
      externalFinalityEvidenceRef: null,
      fiatSettlementEvidenceRef: null,
      reconciliationStatus: 'PENDING',
      lifecycleStage: 'CREATED',
      providerAuthenticated: false,
      createdAt: this.now(),
      updatedAt: this.now(),
    });
  }

  async processBlockchainObservation(input: {
    readonly fundingId: string;
    readonly externalTransactionRef: string;
    readonly externalAmountMinor: bigint;
    readonly blockOrSequence: string;
    readonly idempotencyKey: string;
  }): Promise<CreditAttemptResult> {
    const dup = this.creditByIdempotency.get(input.idempotencyKey);
    if (dup) {
      const funding = this.funds.get(dup);
      if (funding) {
        return Object.freeze({
          credited: funding.lifecycleStage === 'CREDITED' || funding.lifecycleStage === 'RECONCILED',
          funding,
          eligibleFiatFunding: eligibleFiatFundingStage(funding.lifecycleStage),
          duplicate: true,
        });
      }
    }

    const funding = this.funds.get(input.fundingId);
    if (!funding) {
      throw new Error(`unknown funding ${input.fundingId}`);
    }

    const instrument = findApprovedInstrument(approvedSettlementInstrumentRegistry(), funding.instrumentKey);
    if (!instrument || !instrumentUsable(instrument)) {
      return this.reject(funding, 'unsupported_contract');
    }

    const risk = evaluateInstrumentRiskRestrictions(instrument, this.now());
    if (risk.restricted) {
      return this.reject(this.withStage(funding, 'EXCEPTION'), risk.code);
    }

    let current = this.withStage(funding, 'AWAITING_FUNDING');
    current = this.withStage(current, 'EXTERNAL_FUNDS_DETECTED');
    current = Object.freeze({
      ...current,
      externalTransactionRef: input.externalTransactionRef,
      externalAmountMinor: input.externalAmountMinor,
      updatedAt: this.now(),
    });

    // Blockchain observation alone is insufficient for fiat eligibility.
    const verifyOnly = await this.adapter.verifyExternalTransaction({
      instrumentKey: funding.instrumentKey,
      externalTransactionRef: input.externalTransactionRef,
      observedAmount: Money.fromMinorUnits(input.externalAmountMinor, funding.fiatCurrency),
      blockOrSequence: input.blockOrSequence,
    });
    if (!verifyOnly.ok || !verifyOnly.value.verified) {
      current = this.withStage(current, 'EXTERNAL_FINALITY_PENDING');
      this.persist(current);
      return Object.freeze({
        credited: false,
        funding: current,
        eligibleFiatFunding: false,
        code: 'BLOCKCHAIN_OBSERVATION_ONLY',
      });
    }

    current = this.withStage(current, 'COMPLIANCE_PENDING');
    const tokenToFiatMinor =
      instrument.tokenPrecision > 2
        ? input.externalAmountMinor / 10n ** BigInt(instrument.tokenPrecision - 2)
        : input.externalAmountMinor;
    const compliance = evaluateExternalFundingCompliance(this.screening, {
      fundingId: funding.fundingId,
      screeningSubject: {
        legalName: funding.principalRef,
        destinationCountry: instrument.supportedJurisdictions[0] ?? 'US',
        coordinateRef: funding.principalRef,
        kind: 'PERSON',
      },
      declaredPurpose: 'external_stablecoin_settlement',
      amountMinor: tokenToFiatMinor,
      crossBorder: false,
      travelRuleRequired: tokenToFiatMinor > 1_000_00n,
    });
    if (!compliance.compliant) {
      return this.reject(
        this.withStage(
          Object.freeze({
            ...current,
            complianceEvidenceRef: compliance.bundleRef,
            updatedAt: this.now(),
          }),
          'REJECTED',
        ),
        'COMPLIANCE_FAILED',
      );
    }
    current = Object.freeze({
      ...current,
      complianceEvidenceRef: compliance.bundleRef,
      updatedAt: this.now(),
    });
    current = this.withStage(current, 'EXTERNAL_FINALITY_PENDING');

    const authEvent = await this.adapter.ingestAuthenticatedProviderEvent({
      idempotencyKey: input.idempotencyKey,
      transactionId: funding.fundingId,
      instrumentKey: instrument.instrumentKey,
      externalTransactionRef: input.externalTransactionRef,
      contractIdentifier: instrument.contractIdentifier ?? '',
      networkId: instrument.externalNetworkId,
    });
    const providerAuthenticated = authEvent?.ok === true;
    if (!providerAuthenticated) {
      this.persist(current);
      return Object.freeze({
        credited: false,
        funding: current,
        eligibleFiatFunding: false,
        code: 'PROVIDER_AUTH_REQUIRED',
      });
    }

    current = this.withStage(current, 'EXTERNAL_FINALITY_VERIFIED');
    current = Object.freeze({
      ...current,
      providerAuthenticated: true,
      sourceVerificationRef: `provider://${this.adapter.providerId}/${input.externalTransactionRef}`,
      externalFinalityEvidenceRef: `finality://${input.blockOrSequence}`,
      updatedAt: this.now(),
    });
    current = this.withStage(current, 'FIAT_CONVERSION_PENDING');

    const conversion = await this.adapter.confirmFiatConversion(funding.fundingId, `conv_${funding.fundingId}`);
    if (!conversion.ok) {
      return this.reject(this.withStage(current, 'EXCEPTION'), 'FIAT_CONVERSION_FAILED');
    }
    current = Object.freeze({
      ...current,
      confirmedFiatMinor: conversion.value.fiatAmount.minorUnits,
      feesMinor: conversion.value.feesMinor,
      fiatSettlementEvidenceRef: conversion.value.providerReference,
      updatedAt: this.now(),
    });
    current = this.withStage(current, 'FIAT_SETTLEMENT_CONFIRMED');

    const admission = evaluateExternalFundingAdmission({
      nowUtc: this.now(),
      issuerIdentity: instrument.issuerIdentity,
      externalNetwork: instrument.externalNetworkId,
      contractIdentifier: instrument.contractIdentifier,
      providerIdentity: instrument.supportedProviderId,
      providerAuthenticated: true,
      complianceVerified: true,
      externalFinalityConfirmed: true,
      fiatConversionOrSettlementObligationConfirmed: true,
      confirmationId: conversion.value.conversionId,
      evidenceExpiresAtUtc: asUtcInstant(new Date(Date.parse(this.now()) + 3_600_000).toISOString()),
    });
    if (!admission.eligibleFiatFunding) {
      return this.reject(current, admission.code);
    }

    current = this.withStage(current, 'LEDGER_POSTING_AUTHORIZED');
    current = this.withStage(current, 'CREDITED');
    current = Object.freeze({
      ...current,
      reconciliationStatus: 'PENDING',
      updatedAt: this.now(),
    });
    this.creditByIdempotency.set(input.idempotencyKey, funding.fundingId);
    this.persist(current);
    return Object.freeze({
      credited: true,
      funding: current,
      eligibleFiatFunding: true,
      duplicate: false,
    });
  }

  reconcile(fundingId: string): ExternalFundingRecord | null {
    const row = this.funds.get(fundingId);
    if (!row) {
      return null;
    }
    if (row.lifecycleStage !== 'CREDITED') {
      return row;
    }
    const next = this.withStage(
      Object.freeze({
        ...row,
        reconciliationStatus: 'MATCHED' as const,
        updatedAt: this.now(),
      }),
      'RECONCILED',
    );
    return this.persist(next);
  }

  get(fundingId: string): ExternalFundingRecord | null {
    return this.funds.get(fundingId) ?? null;
  }

  private withStage(record: ExternalFundingRecord, stage: ExternalFundingRecord['lifecycleStage']): ExternalFundingRecord {
    const moved = advanceLifecycle(record.lifecycleStage, stage);
    if (!moved.ok) {
      return record;
    }
    return Object.freeze({
      ...record,
      lifecycleStage: moved.stage,
      updatedAt: this.now(),
    });
  }

  private reject(record: ExternalFundingRecord, code: string): CreditAttemptResult {
    const next =
      record.lifecycleStage === 'REJECTED'
        ? record
        : this.withStage(Object.freeze({ ...record, reconciliationStatus: 'EXCEPTION' as const }), 'REJECTED');
    this.persist(next);
    return Object.freeze({
      credited: false,
      funding: next,
      eligibleFiatFunding: false,
      code,
    });
  }

  private persist(record: ExternalFundingRecord): ExternalFundingRecord {
    const frozen = Object.freeze({ ...record });
    this.funds.set(record.fundingId, frozen);
    return frozen;
  }
}