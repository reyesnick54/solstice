import type {
  CapacityDiscoveryQuery,
  MandatePort,
  PegClaimPort,
  PrismFundingReservationRef,
  ProductiveCapacityOfferV1,
  ProductiveCapacityReservationV1,
  ProductiveCapacityTelemetryPort,
  ProviderConfirmationPort,
  UtcIso,
} from './types.ts';
import { constraintsSatisfied, parseResourceConstraints } from './constraints.ts';
import { productiveCapacityCommitment, productiveCapacityHmacHex, verifyProductiveCapacityHmac } from './crypto.ts';
import { createEconomicCapacityEvaluationEngine } from './evaluation-engine.ts';
import { createProductiveCapacityDiscoveryEngine } from './discovery-engine.ts';
import { ProductiveCapacityReservationStore } from './reservation-store.ts';
import { RESERVABLE_SUPPLY_TIERS } from './taxonomy.ts';

export type ProductiveCapacityReservationEnginePorts = {
  readonly discovery: ReturnType<typeof createProductiveCapacityDiscoveryEngine>;
  readonly store: ProductiveCapacityReservationStore;
  readonly providerConfirmation: ProviderConfirmationPort;
  readonly mandate: MandatePort;
  readonly pegClaims: PegClaimPort;
  readonly telemetry?: ProductiveCapacityTelemetryPort;
  readonly signingSecretUtf8: string;
};

export type ReservationRequest = {
  readonly offer: ProductiveCapacityOfferV1;
  readonly quantity: string;
  readonly principalRef: string;
  readonly windowStart: UtcIso;
  readonly windowEnd: UtcIso;
  readonly mandateRef: string | null;
  readonly commercialAgreementRef?: string | null;
  readonly proofOfEconomicIntentRef?: string | null;
  readonly fundingReservation?: PrismFundingReservationRef | null;
  readonly nowUtc: UtcIso;
  readonly reservationExpiresAt: UtcIso;
};

export type ReservationOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: string; readonly message: string };

function transition(
  reservation: ProductiveCapacityReservationV1,
  status: ProductiveCapacityReservationV1['reservationStatus'],
  patch: Partial<ProductiveCapacityReservationV1>,
  nowUtc: UtcIso,
): ProductiveCapacityReservationV1 {
  return Object.freeze({
    ...reservation,
    ...patch,
    reservationStatus: status,
    updatedAt: nowUtc,
  });
}

export class ProductiveCapacityReservationEngine {
  private readonly evaluator = createEconomicCapacityEvaluationEngine();
  private readonly ports: ProductiveCapacityReservationEnginePorts;

  constructor(ports: ProductiveCapacityReservationEnginePorts) {
    this.ports = ports;
  }

  registerOffer(offer: ProductiveCapacityOfferV1): ReservationOutcome<ProductiveCapacityOfferV1> {
    const sigOk = this.verifyOfferSignature(offer);
    if (!sigOk) {
      return { ok: false, code: 'INVALID_OFFER_SIGNATURE', message: 'offer signature failed verification' };
    }
    if (!RESERVABLE_SUPPLY_TIERS.includes(offer.supplyTier)) {
      return {
        ok: false,
        code: 'THEORETICAL_CAPACITY',
        message: 'theoretical or non-commercial capacity cannot be advertised for reservation',
      };
    }
    for (const fingerprint of offer.claimFingerprints) {
      const dup = this.ports.pegClaims.findDuplicate(offer.productiveAssetId, fingerprint);
      if (dup?.reservationId) {
        return { ok: false, code: 'DUPLICATE_PRODUCTIVE_CLAIM', message: 'claim fingerprint already reserved' };
      }
    }
    this.ports.discovery.registerOffer(offer);
    this.ports.store.setOfferSnapshot(offer);
    return { ok: true, value: offer };
  }

  async requestReservation(input: ReservationRequest): Promise<ReservationOutcome<ProductiveCapacityReservationV1>> {
    const offer = input.offer;
    if (offer.offerStatus === 'WITHDRAWN') {
      return { ok: false, code: 'OFFER_WITHDRAWN', message: 'provider withdrew capacity before confirmation' };
    }
    if (input.mandateRef && !this.ports.mandate.mandateActive(input.mandateRef, input.principalRef)) {
      return { ok: false, code: 'MANDATE_DENIED', message: 'principal lacks mandate for this reservation' };
    }
    const evaluationQuery: CapacityDiscoveryQuery = {
      windowStart: input.windowStart,
      windowEnd: input.windowEnd,
      nowUtc: input.nowUtc,
    };
    const evaluation = this.evaluator.evaluate(offer, evaluationQuery);
    if (!evaluation.qualified) {
      return { ok: false, code: 'OFFER_NOT_QUALIFIED', message: evaluation.reasons.join(',') };
    }
    const constraints = parseResourceConstraints(offer);
    if (constraints) {
      const ok = constraintsSatisfied(constraints, input.quantity, input.windowStart, input.windowEnd);
      if (!ok.ok) {
        return { ok: false, code: ok.code, message: 'resource-specific constraints not satisfied' };
      }
    }
    const consistency = this.checkCapacityConsistency(offer, input.quantity);
    if (!consistency.ok) {
      return consistency;
    }
    if (this.ports.telemetry) {
      const telem = await this.ports.telemetry.latestAvailability({
        productiveAssetId: offer.productiveAssetId,
        windowStart: input.windowStart,
        windowEnd: input.windowEnd,
      });
      if (telem && BigInt(telem.reportedQuantity) < BigInt(input.quantity)) {
        return {
          ok: false,
          code: 'TELEMETRY_BELOW_REQUEST',
          message: 'telemetry suggests insufficient availability; provider confirmation still required',
        };
      }
    }

    const reservationId = `pcr_${productiveCapacityCommitment({
      kind: 'RESERVATION_ID',
      offerId: offer.offerId,
      principal: input.principalRef,
      at: input.nowUtc,
    }).slice(0, 24)}`;

    let reservation: ProductiveCapacityReservationV1 = Object.freeze({
      schema: 'sunrey.sff3.productive-capacity-reservation.v1',
      reservationId,
      offerRef: offer.offerId,
      requestingPrincipalRef: input.principalRef,
      productiveAssetRef: offer.productiveAssetId,
      reservedQuantity: input.quantity,
      unit: offer.unitOfCapacity,
      reservedServiceWindowStart: input.windowStart,
      reservedServiceWindowEnd: input.windowEnd,
      commercialAgreementRef: input.commercialAgreementRef ?? null,
      providerConfirmationRef: null,
      requiredFundingReservationRef: input.fundingReservation?.fundingReservationId ?? null,
      performanceConditions: offer.performanceRequirements,
      reservationExpiresAt: input.reservationExpiresAt,
      reservationStatus: 'REQUESTED',
      evidenceRefs: Object.freeze(offer.verificationEvidence.map((e) => e.evidenceId)),
      proofOfEconomicIntentRef: input.proofOfEconomicIntentRef ?? null,
      mandateRef: input.mandateRef,
      productiveClaimRefs: Object.freeze([...offer.claimFingerprints]),
      createdAt: input.nowUtc,
      updatedAt: input.nowUtc,
    });

    reservation = transition(reservation, 'PROVIDER_CONFIRMATION_PENDING', {}, input.nowUtc);
    this.ports.store.putReservation(reservation);

    const confirmation = await this.ports.providerConfirmation.requestConfirmation({
      offerId: offer.offerId,
      quantity: input.quantity,
      principalRef: input.principalRef,
      reservationId,
    });

    if (!confirmation.authenticated) {
      reservation = transition(reservation, 'EXCEPTION', {}, input.nowUtc);
      this.ports.store.putReservation(reservation);
      return {
        ok: false,
        code: 'PROVIDER_UNCONFIRMED',
        message: 'external provider did not authenticate capacity confirmation',
      };
    }

    reservation = transition(
      reservation,
      'PROVISIONALLY_RESERVED',
      { providerConfirmationRef: confirmation.confirmationRef },
      input.nowUtc,
    );
    this.ports.store.putReservation(reservation);

    const postConfirmConsistency = this.checkCapacityConsistency(offer, input.quantity, reservationId);
    if (!postConfirmConsistency.ok) {
      reservation = transition(reservation, 'CANCELLED', {}, input.nowUtc);
      this.ports.store.putReservation(reservation);
      return postConfirmConsistency;
    }

    for (const fingerprint of offer.claimFingerprints) {
      const peg = this.ports.pegClaims.registerOccupancy({
        claimFingerprint: fingerprint,
        productiveAssetId: offer.productiveAssetId,
        occupiedQuantity: input.quantity,
        reservationId,
      });
      if (!peg.ok) {
        reservation = transition(reservation, 'DISPUTED', {}, input.nowUtc);
        this.ports.store.putReservation(reservation);
        return { ok: false, code: peg.code, message: 'productive economic graph rejected duplicate claim' };
      }
    }

    reservation = transition(reservation, 'CONFIRMED', {}, input.nowUtc);
    this.ports.store.putReservation(reservation);
    return { ok: true, value: reservation };
  }

  activateReservation(reservationId: string, nowUtc: UtcIso): ReservationOutcome<ProductiveCapacityReservationV1> {
    const current = this.ports.store.getReservation(reservationId);
    if (!current) {
      return { ok: false, code: 'NOT_FOUND', message: 'reservation missing' };
    }
    if (current.reservationStatus !== 'CONFIRMED') {
      return { ok: false, code: 'INVALID_STATE', message: 'only confirmed reservations may activate' };
    }
    const next = transition(current, 'ACTIVE', {}, nowUtc);
    this.ports.store.putReservation(next);
    return { ok: true, value: next };
  }

  cancelReservation(reservationId: string, nowUtc: UtcIso): ReservationOutcome<ProductiveCapacityReservationV1> {
    const current = this.ports.store.getReservation(reservationId);
    if (!current) {
      return { ok: false, code: 'NOT_FOUND', message: 'reservation missing' };
    }
    for (const fingerprint of current.productiveClaimRefs) {
      this.ports.pegClaims.releaseOccupancy(fingerprint);
    }
    const next = transition(current, 'CANCELLED', {}, nowUtc);
    this.ports.store.putReservation(next);
    return { ok: true, value: next };
  }

  amendReservation(
    reservationId: string,
    patch: {
      readonly quantity?: string;
      readonly windowStart?: UtcIso;
      readonly windowEnd?: UtcIso;
      readonly commercialAgreementRef?: string;
    },
    nowUtc: UtcIso,
  ): ReservationOutcome<ProductiveCapacityReservationV1> {
    const current = this.ports.store.getReservation(reservationId);
    if (!current) {
      return { ok: false, code: 'NOT_FOUND', message: 'reservation missing' };
    }
    if (!patch.commercialAgreementRef) {
      return { ok: false, code: 'AMENDMENT_REQUIRES_AGREEMENT', message: 'amendments require agreement update' };
    }
    const offer = this.ports.store.getOfferSnapshot(current.offerRef);
    if (!offer) {
      return { ok: false, code: 'OFFER_MISSING', message: 'offer snapshot missing' };
    }
    const quantity = patch.quantity ?? current.reservedQuantity;
    const consistency = this.checkCapacityConsistency(offer, quantity, reservationId);
    if (!consistency.ok) {
      return consistency;
    }
    const next = transition(
      current,
      'CONFIRMED',
      {
        reservedQuantity: quantity,
        reservedServiceWindowStart: patch.windowStart ?? current.reservedServiceWindowStart,
        reservedServiceWindowEnd: patch.windowEnd ?? current.reservedServiceWindowEnd,
        commercialAgreementRef: patch.commercialAgreementRef,
      },
      nowUtc,
    );
    this.ports.store.putReservation(next);
    return { ok: true, value: next };
  }

  private checkCapacityConsistency(
    offer: ProductiveCapacityOfferV1,
    additionalQuantity: string,
    excludeReservationId?: string,
  ): ReservationOutcome<true> {
    const ledger = this.ports.store.aggregateLedger(offer);
    let incoming = BigInt(additionalQuantity);
    if (excludeReservationId) {
      const existing = this.ports.store.getReservation(excludeReservationId);
      if (existing) {
        incoming -= BigInt(existing.reservedQuantity);
      }
    }
    const total = ledger.reservedConfirmed + ledger.reservedProvisional + incoming;
    if (total > ledger.commerciallyAvailable && !ledger.overbookingAllowed) {
      return {
        ok: false,
        code: 'OVERALLOCATION',
        message: 'aggregate reservations exceed verified available capacity',
      };
    }
    return { ok: true, value: true };
  }

  private verifyOfferSignature(offer: ProductiveCapacityOfferV1): boolean {
    const payload = productiveCapacityCommitment({
      kind: 'OFFER_SIGNING_PAYLOAD',
      offerId: offer.offerId,
      offerVersion: String(offer.offerVersion),
      productiveAssetId: offer.productiveAssetId,
      operator: offer.authorizedOperatorRef,
      quantity: offer.availableQuantity,
      priceMinor: offer.commercialPrice.amountMinor,
      currency: offer.commercialPrice.currency,
      windowStart: offer.availabilityWindowStart,
      windowEnd: offer.availabilityWindowEnd,
    });
    return verifyProductiveCapacityHmac(this.ports.signingSecretUtf8, payload, offer.signature);
  }
}

export function signOfferPayload(secretUtf8: string, offer: ProductiveCapacityOfferV1): string {
  const payload = productiveCapacityCommitment({
    kind: 'OFFER_SIGNING_PAYLOAD',
    offerId: offer.offerId,
    offerVersion: String(offer.offerVersion),
    productiveAssetId: offer.productiveAssetId,
    operator: offer.authorizedOperatorRef,
    quantity: offer.availableQuantity,
    priceMinor: offer.commercialPrice.amountMinor,
    currency: offer.commercialPrice.currency,
    windowStart: offer.availabilityWindowStart,
    windowEnd: offer.availabilityWindowEnd,
  });
  return productiveCapacityHmacHex(secretUtf8, payload);
}