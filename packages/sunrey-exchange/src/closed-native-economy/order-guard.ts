import { evaluateAssetAdmissionFirewall } from '@solstice/payments/prism';

import { SKYREY_COIN_NATIVE_ASSET_ID, SIMULATION_USD_QUOTE_ASSET_ID } from '../ids.ts';
import { isSkyreySimulationUsdMarket } from '../native-clearing/markets.ts';
import { nativePairAllowlisted } from './listing.ts';

export type ClosedNativeOrderGuardInput = {
  readonly nowUtc: string;
  readonly baseAssetId: string;
  readonly quoteAssetId: string;
  readonly marketFamily?: string;
  readonly marketId?: string;
  readonly tradingProfile?: 'simulation' | 'testnet' | 'live';
};

export function validateClosedNativeTradingPair(input: ClosedNativeOrderGuardInput): {
  readonly ok: boolean;
  readonly code: string;
  readonly reasonCodes: readonly string[];
} {
  if (input.marketFamily && input.marketFamily !== 'DIGITAL_ASSET') {
    return Object.freeze({ ok: true, code: 'NON_MONETARY_PRESERVED', reasonCodes: Object.freeze([]) });
  }

  if (input.marketId != null && isSkyreySimulationUsdMarket(input.marketId)) {
    if (input.tradingProfile === 'live') {
      return Object.freeze({
        ok: false,
        code: 'SKYREY_LIVE_TRADING_DENIED',
        reasonCodes: Object.freeze(['skyrey-exchange-live-trading LICENSE_REQUIRED']),
      });
    }
    if (
      input.baseAssetId === SKYREY_COIN_NATIVE_ASSET_ID &&
      input.quoteAssetId === SIMULATION_USD_QUOTE_ASSET_ID &&
      (input.tradingProfile === 'simulation' || input.tradingProfile === 'testnet')
    ) {
      return Object.freeze({ ok: true, code: 'SKYREY_TESTNET_LISTED', reasonCodes: Object.freeze([]) });
    }
    return Object.freeze({
      ok: false,
      code: 'SKYREY_MARKET_NOT_LISTED',
      reasonCodes: Object.freeze(['NOT_ON_NATIVE_ALLOWLIST']),
    });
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