import { evaluateAssetAdmissionFirewall } from '@solstice/payments/prism';

import { nativePairAllowlisted } from './listing.ts';

export type ClosedNativeOrderGuardInput = {
  readonly nowUtc: string;
  readonly baseAssetId: string;
  readonly quoteAssetId: string;
  readonly marketFamily?: string;
};

export function validateClosedNativeTradingPair(input: ClosedNativeOrderGuardInput): {
  readonly ok: boolean;
  readonly code: string;
  readonly reasonCodes: readonly string[];
} {
  if (input.marketFamily && input.marketFamily !== 'DIGITAL_ASSET') {
    return Object.freeze({ ok: true, code: 'NON_MONETARY_PRESERVED', reasonCodes: Object.freeze([]) });
  }

  const pairOk = nativePairAllowlisted(input.baseAssetId, input.quoteAssetId);
  if (pairOk) {
    return Object.freeze({ ok: true, code: 'AUTHORIZED', reasonCodes: Object.freeze([]) });
  }

  const admission = evaluateAssetAdmissionFirewall({
    nowUtc: input.nowUtc,
    subsystem: 'ORDER_VALIDATION',
    action: 'ADD_EXTERNAL_TRADING_PAIR',
    identity: {
      nativeAssetId: input.baseAssetId,
      declaredSymbol: input.quoteAssetId,
      marketFamily: input.marketFamily ?? 'DIGITAL_ASSET',
    },
  });

  return Object.freeze({
    ok: false,
    code: 'CLOSED_NATIVE_ECONOMY_DENIED',
    reasonCodes: Object.freeze([...admission.reasonCodes, 'NOT_ON_NATIVE_ALLOWLIST']),
  });
}