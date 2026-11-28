import { asUtcInstant } from '../../../../domain/src/time.ts';
import { asSpendabilityReservationId } from '../ids.ts';
import type { SettlementAmount, SettlementAssetRef, AuthenticatedEvidenceRef } from './types.ts';
import type { PredicateEvaluationContext } from './predicates.ts';
import type { BuildSettlementInstructionInput } from './builder.ts';
import type { SettlementPredicateKind } from './taxonomy.ts';

const preds = (...kinds: SettlementPredicateKind[]): readonly SettlementPredicateKind[] => Object.freeze(kinds);

export const ATLAS_MDCS_SIM_NOW = asUtcInstant('2026-11-28T14:00:00.000Z');

const usdFiat = (minor: bigint): SettlementAssetRef =>
  Object.freeze({ kind: 'FIAT', currencyOrAssetCode: 'USD', networkRef: null });

const eurFiat = (): SettlementAssetRef =>
  Object.freeze({ kind: 'FIAT', currencyOrAssetCode: 'EUR', networkRef: null });

const amount = (minor: bigint, asset: SettlementAssetRef): SettlementAmount =>
  Object.freeze({ amountMinor: minor, asset });

export function evidenceRef(kind: string, ref: string): AuthenticatedEvidenceRef {
  return Object.freeze({
    evidenceRef: ref,
    sealedAt: ATLAS_MDCS_SIM_NOW,
    evidenceKind: kind,
  });
}

export function baselinePredicateContext(): PredicateEvaluationContext {
  return Object.freeze({
    now: ATLAS_MDCS_SIM_NOW,
    reservationEvidenceRefs: Object.freeze([
      evidenceRef('ATLAS_FUNDS_RESERVATION', 'ev_reservation_1'),
      evidenceRef('ATLAS_SPENDABILITY_DECISION', 'ev_spend_1'),
    ]),
    counterpartyCredentialEvidenceRefs: Object.freeze([
      evidenceRef('COUNTERPARTY_CREDENTIAL_ATTESTATION', 'ev_cp_1'),
    ]),
    deliveryEvidenceRefs: Object.freeze([evidenceRef('DELIVERY_CONFIRMATION_EVIDENCE', 'ev_del_1')]),
    contractualAuthorizationRefs: Object.freeze([
      evidenceRef('CONTRACTUAL_AUTHORIZATION_EVIDENCE', 'ev_contract_1'),
    ]),
    policyEligibilityRefs: Object.freeze([
      evidenceRef('INSTITUTIONAL_POLICY_COMPILATION', 'ev_policy_1'),
    ]),
    institutionalApprovalRefs: Object.freeze([
      evidenceRef('INSTITUTIONAL_APPROVAL_EVIDENCE', 'ev_inst_appr_1'),
    ]),
    blockchainFinalityRefs: Object.freeze([evidenceRef('CHAIN_FINALITY_EVIDENCE', 'ev_chain_1')]),
    externalPaymentConfirmationRefs: Object.freeze([
      evidenceRef('EXTERNAL_PAYMENT_CONFIRMATION', 'ev_pay_conf_1'),
    ]),
  });
}

export function institutionalSameCurrencyPayment(seed: string): BuildSettlementInstructionInput {
  return {
    seed,
    originalActionIntentRef: `intent_mdcs_${seed}`,
    authorizedPrincipalId: 'principal:treasurer',
    institutionId: 'inst:sim-bank-north',
    sourceAccountRef: 'pacct:north-operating',
    destinationAccountRef: 'pacct:counterparty-main',
    sourceAsset: usdFiat(5_000_000n),
    destinationAsset: usdFiat(5_000_000n),
    principalAmount: amount(5_000_000n, usdFiat(5_000_000n)),
    counterpartyRefs: Object.freeze(['cp:vendor-a']),
    authorizationEvidenceRefs: Object.freeze(['ev_auth_1']),
    reservationRefs: Object.freeze([asSpendabilityReservationId('sres_mdcs_1')]),
    dependencyEdges: Object.freeze([]),
    executionDeadline: asUtcInstant('2026-11-28T18:00:00.000Z'),
    idempotencyKey: `idem_${seed}`,
    correlationId: `corr_${seed}`,
    dvpKind: 'ORCHESTRATED_NON_ATOMIC',
    createdAt: ATLAS_MDCS_SIM_NOW,
    legs: Object.freeze([
      {
        kind: 'INSTITUTIONAL_BANK_TRANSFER',
        ordinal: 1,
        sourceAmount: amount(5_000_000n, usdFiat(5_000_000n)),
        destinationAmount: amount(5_000_000n, usdFiat(5_000_000n)),
        institutionId: 'inst:sim-bank-north',
        accountRef: 'pacct:north-operating',
        counterpartyRef: 'cp:vendor-a',
        prerequisiteOrdinals: [],
        requiredPredicates: preds('VALID_COUNTERPARTY_CREDENTIALS', 'REQUIRED_INSTITUTIONAL_APPROVAL'),
        authorityRequired: true,
        atomicExecutionSupported: false,
      },
    ]),
  };
}

export function crossCurrencyFxPayment(seed: string): BuildSettlementInstructionInput {
  return {
    ...institutionalSameCurrencyPayment(seed),
    sourceAsset: usdFiat(1_000_000n),
    destinationAsset: eurFiat(),
    principalAmount: amount(1_000_000n, usdFiat(1_000_000n)),
    legs: Object.freeze([
      {
        kind: 'FX_CONVERSION',
        ordinal: 1,
        sourceAmount: amount(1_000_000n, usdFiat(1_000_000n)),
        destinationAmount: amount(920_000n, eurFiat()),
        institutionId: 'inst:sim-bank-north',
        accountRef: 'pacct:north-fx',
        counterpartyRef: 'cp:fx-desk',
        prerequisiteOrdinals: [],
        requiredPredicates: preds('POLICY_ELIGIBILITY'),
        authorityRequired: true,
        atomicExecutionSupported: false,
      },
      {
        kind: 'INSTITUTIONAL_BANK_TRANSFER',
        ordinal: 2,
        sourceAmount: amount(920_000n, eurFiat()),
        destinationAmount: amount(920_000n, eurFiat()),
        institutionId: 'inst:sim-bank-north',
        accountRef: 'pacct:north-fx',
        counterpartyRef: 'cp:beneficiary-eu',
        prerequisiteOrdinals: [1],
        requiredPredicates: preds('REQUIRED_INSTITUTIONAL_APPROVAL'),
        authorityRequired: true,
        atomicExecutionSupported: false,
      },
    ]),
  };
}

export function conditionalDeliveryPayment(seed: string): BuildSettlementInstructionInput {
  const base = institutionalSameCurrencyPayment(seed);
  return {
    ...base,
    dvpKind: 'DELIVERY_VERSUS_PAYMENT',
    legs: Object.freeze([
      {
        kind: 'INSTITUTIONAL_BANK_TRANSFER',
        ordinal: 1,
        sourceAmount: base.legs[0]!.sourceAmount,
        destinationAmount: base.legs[0]!.destinationAmount,
        institutionId: base.legs[0]!.institutionId,
        accountRef: base.legs[0]!.accountRef,
        counterpartyRef: base.legs[0]!.counterpartyRef,
        prerequisiteOrdinals: [],
        requiredPredicates: preds('CONFIRMED_DELIVERY_EVIDENCE'),
        authorityRequired: true,
        atomicExecutionSupported: false,
      },
    ]),
  };
}

export function nativePurchaseWithFiat(seed: string): BuildSettlementInstructionInput {
  const srAsset: SettlementAssetRef = Object.freeze({
    kind: 'NATIVE_SR',
    currencyOrAssetCode: 'SUNREY',
    networkRef: 'sunrey-chain-sim',
  });
  return {
    ...institutionalSameCurrencyPayment(seed),
    destinationAsset: srAsset,
    legs: Object.freeze([
      {
        kind: 'INTERNAL_FIAT_LEDGER_POSTING',
        ordinal: 1,
        sourceAmount: amount(2_500_000n, usdFiat(2_500_000n)),
        destinationAmount: null,
        institutionId: null,
        accountRef: 'ledger:customer-cash',
        counterpartyRef: 'exchange:consumer',
        prerequisiteOrdinals: [],
        requiredPredicates: preds('POLICY_ELIGIBILITY'),
        authorityRequired: true,
        atomicExecutionSupported: true,
      },
      {
        kind: 'NATIVE_BLOCKCHAIN_TRANSFER',
        ordinal: 2,
        sourceAmount: amount(100n, srAsset),
        destinationAmount: amount(100n, srAsset),
        institutionId: null,
        accountRef: 'custody:hot-wallet',
        counterpartyRef: 'customer:wallet',
        prerequisiteOrdinals: [1],
        requiredPredicates: preds('REQUIRED_BLOCKCHAIN_FINALITY'),
        authorityRequired: true,
        atomicExecutionSupported: true,
      },
    ]),
  };
}

export function dualLegPartialFailure(seed: string): BuildSettlementInstructionInput {
  return {
    ...crossCurrencyFxPayment(seed),
    legs: Object.freeze([
      {
        kind: 'FX_CONVERSION',
        ordinal: 1,
        sourceAmount: amount(1_000_000n, usdFiat(1_000_000n)),
        destinationAmount: amount(920_000n, eurFiat()),
        institutionId: 'inst:sim-bank-north',
        accountRef: 'pacct:north-fx',
        counterpartyRef: 'cp:fx-desk',
        prerequisiteOrdinals: [],
        requiredPredicates: preds('POLICY_ELIGIBILITY'),
        authorityRequired: true,
        atomicExecutionSupported: false,
      },
      {
        kind: 'INSTITUTIONAL_BANK_TRANSFER',
        ordinal: 2,
        sourceAmount: amount(920_000n, eurFiat()),
        destinationAmount: amount(920_000n, eurFiat()),
        institutionId: 'inst:sim-bank-south',
        accountRef: 'pacct:south-paused',
        counterpartyRef: 'cp:beneficiary-eu',
        prerequisiteOrdinals: [1],
        requiredPredicates: preds('REQUIRED_INSTITUTIONAL_APPROVAL'),
        authorityRequired: true,
        atomicExecutionSupported: false,
      },
    ]),
  };
}