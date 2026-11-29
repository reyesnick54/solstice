import { createHash } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import type { EconomicSettlementCapsule } from '../../../sff-shared-foundations/src/objects/types.ts';
import { authorizeQuoteForExecution } from './quote-service.ts';
import type { CapsuleQuoteValidity, ExecutableEconomicQuote, LiquidityReservation } from './types.ts';

function digest(label: string, payload: string): string {
  return createHash('sha256').update(`SUNREY|PRISM|${label}|v1|${payload}`).digest('hex');
}

export function bindQuoteValidityToCapsule(input: {
  readonly capsule: EconomicSettlementCapsule;
  readonly quote: ExecutableEconomicQuote;
  readonly reservation: LiquidityReservation | null;
  readonly now: UtcInstant;
}): CapsuleQuoteValidity {
  const reasons: string[] = [];
  const auth = authorizeQuoteForExecution(input.quote, input.now);
  reasons.push(...auth);

  if (input.reservation) {
    if (input.reservation.quoteId !== input.quote.quoteId) {
      reasons.push('RESERVATION_QUOTE_MISMATCH');
    }
    if (
      input.reservation.settlementCapsuleRef &&
      input.reservation.settlementCapsuleRef !== input.capsule.objectId
    ) {
      reasons.push('CAPSULE_REF_MISMATCH');
    }
    if (input.reservation.lifecycle !== 'ACTIVE' && input.reservation.lifecycle !== 'PARTIALLY_CONSUMED') {
      reasons.push('RESERVATION_NOT_ACTIVE');
    }
  } else if (input.quote.classification === 'EXECUTABLE_RESERVED') {
    reasons.push('RESERVED_QUOTE_REQUIRES_RESERVATION');
  }

  const quoteDigest = digest('QUOTE', `${input.quote.quoteId}|${input.quote.providerBindingDigest}`);
  const reservationDigest = input.reservation
    ? digest('RESERVATION', `${input.reservation.reservationId}|${input.reservation.idempotencyKey}`)
    : null;

  return Object.freeze({
    valid: reasons.length === 0,
    reasons: Object.freeze(reasons),
    quoteCommitmentDigest: quoteDigest,
    reservationCommitmentDigest: reservationDigest,
  });
}