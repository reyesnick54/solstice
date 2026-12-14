import { assertLiveCapabilityActive, type LiveCapabilityEnv } from '@solstice/config';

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

  constructor(input: { readonly env?: LiveCapabilityEnv } = {}) {
    this.env = input.env ?? process.env;
    assertLiveCapabilityActive('helios.broker.alpaca_paper', this.env);
  }

  private guard(): void {
    assertLiveCapabilityActive('helios.broker.alpaca_paper', this.env);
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