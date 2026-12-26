import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';

import type {
  AlpacaAccountSnapshot,
  AlpacaOptionContract,
  AlpacaOptionLifecycleEvent,
  AlpacaOptionOrderRecord,
  AlpacaOptionOrderRequest,
  AlpacaOptionQuote,
} from './types.ts';
import { AlpacaTransportError, type AlpacaTransport } from './transport.ts';

export const ALPACA_PAPER_LIVE_CAPABILITY = 'helios.broker.alpaca_paper' as const;
const ALPACA_PAPER_BASE = 'https://paper-api.alpaca.markets';

/**
 * Live Alpaca paper API transport (ADR-0048 capability `helios.broker.alpaca_paper`).
 * Only this file may contact paper-api.alpaca.markets. Production tests use the simulator.
 */
export class LiveAlpacaPaperTransport implements AlpacaTransport {
  private readonly env: LiveCapabilityEnv;
  private readonly liveCapabilityOptions?: ResolveLiveCapabilitiesOptions;

  constructor(input: { readonly env?: LiveCapabilityEnv; readonly activationStore?: CapabilityActivationStore } = {}) {
    this.env = input.env ?? process.env;
    this.liveCapabilityOptions = input.activationStore ? { activationStore: input.activationStore } : undefined;
    assertLiveCapabilityActive('helios.broker.alpaca_paper', this.env, this.liveCapabilityOptions);
  }

  private guard(): void {
    assertLiveCapabilityActive('helios.broker.alpaca_paper', this.env, this.liveCapabilityOptions);
  }

  async listOptionContracts(_input: {
    readonly underlying: string;
    readonly expiryFrom: string;
    readonly expiryTo: string;
    readonly optionType?: 'CALL' | 'PUT';
  }): Promise<readonly AlpacaOptionContract[]> {
    this.guard();
    void ALPACA_PAPER_BASE;
    throw new AlpacaTransportError('NETWORK', 'live Alpaca option contract mapping is out of simulator scope');
  }

  async getOptionQuotes(_input: { readonly contractIds: readonly string[] }): Promise<readonly AlpacaOptionQuote[]> {
    this.guard();
    throw new AlpacaTransportError('NETWORK', 'live Alpaca option quotes are out of simulator scope');
  }

  async submitOptionOrder(_request: AlpacaOptionOrderRequest): Promise<AlpacaOptionOrderRecord> {
    this.guard();
    throw new AlpacaTransportError('NETWORK', 'live Alpaca option orders are out of simulator scope');
  }

  async getAccountSnapshot(): Promise<AlpacaAccountSnapshot> {
    this.guard();
    throw new AlpacaTransportError('NETWORK', 'live Alpaca account snapshot is out of simulator scope');
  }

  async pullOptionLifecycleEvents(_input: {
    readonly since: string;
  }): Promise<readonly AlpacaOptionLifecycleEvent[]> {
    this.guard();
    return Object.freeze([]);
  }
}