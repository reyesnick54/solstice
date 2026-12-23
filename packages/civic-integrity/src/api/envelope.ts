/**
 * Wave 9 uniform response envelope (P9.1). Used by civic platform and chain SkyRey read APIs.
 */

export type SkyreyApiDataState = 'TESTNET' | 'SIMULATION_FIXTURE';

export type SkyreyApiNetworkState = 'testnet' | 'simulation';

export type SkyreyWave9StateEnvelope = Readonly<{
  readonly dataState: SkyreyApiDataState;
  readonly networkState: SkyreyApiNetworkState;
  readonly testCoinLabel: 'NON_PRODUCTION_TEST_COINS';
}>;

export function skyreyApiDataStateForNetworkId(networkId: string): SkyreyApiDataState {
  return networkId.includes('testnet') ? 'TESTNET' : 'SIMULATION_FIXTURE';
}

export function skyreyApiNetworkStateForNetworkId(networkId: string): SkyreyApiNetworkState {
  return networkId.includes('testnet') ? 'testnet' : 'simulation';
}

export function skyreyWave9StateEnvelope(networkId: string): SkyreyWave9StateEnvelope {
  return Object.freeze({
    dataState: skyreyApiDataStateForNetworkId(networkId),
    networkState: skyreyApiNetworkStateForNetworkId(networkId),
    testCoinLabel: 'NON_PRODUCTION_TEST_COINS',
  });
}

export function wrapSkyreyWave9Body<T extends Record<string, unknown>>(
  networkId: string,
  data: T,
): SkyreyWave9StateEnvelope & T {
  return Object.freeze({ ...skyreyWave9StateEnvelope(networkId), ...data });
}