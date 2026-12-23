import type { SkyreyTradingProfile } from '../policy/facts.ts';
import { canonicalJsonStringify } from './canonical-json.ts';

export type SkyreyChainDataState = 'SIMULATION_FIXTURE' | 'TESTNET';

export type SkyreyChainPublicState = Readonly<{
  readonly dataState: SkyreyChainDataState;
  readonly networkState: SkyreyTradingProfile;
  readonly testCoinLabel: 'NON_PRODUCTION_TEST_COINS';
}>;

export type SkyreyChainPublicEnvelope<T> = Readonly<{
  readonly state: SkyreyChainPublicState;
  readonly data: T;
}>;

export type SkyreyChainEpochRow = Readonly<{
  readonly epoch: string;
  readonly cap_e_minor: string;
  readonly wise_score_w_e: string;
  readonly emitted_e_minor: string;
  readonly settlement_root_hex: string;
  readonly emit_epoch_tx_id: string | null;
  readonly parameter_set_version: string;
  readonly legal_review_state: 'RESEARCH_REQUIRED';
}>;

export type SkyreyChainPublicSnapshot = Readonly<{
  readonly tradingProfile: SkyreyTradingProfile;
  readonly assetId: 'SKYREY_COIN';
  readonly tickerStatus: 'NOT_ASSIGNED';
  readonly supply: Readonly<{
    readonly genesis: string;
    readonly issued: string;
    readonly burned: string;
    readonly circulating: string;
    readonly locked: string;
    readonly reconciliation: 'EXACT';
  }>;
  readonly epochs: readonly SkyreyChainEpochRow[];
  readonly settlementRoots: Readonly<Record<string, Readonly<{ readonly root_hex: string; readonly anchor_tx_id: string | null }>>>;
  readonly voucherKeyCertsByEpoch: Readonly<Record<string, readonly string[]>>;
  readonly spentSerialDigests: Readonly<Set<string>>;
  readonly authorityPublicKeysHex: readonly string[];
  readonly evidenceAnchorsByTxId: Readonly<Record<string, unknown>>;
  readonly markets: readonly Record<string, unknown>[];
}>;

export function skyreyChainDataState(profile: SkyreyTradingProfile): SkyreyChainDataState {
  return profile === 'testnet' ? 'TESTNET' : 'SIMULATION_FIXTURE';
}

export function skyreyChainPublicState(profile: SkyreyTradingProfile): SkyreyChainPublicState {
  return Object.freeze({
    dataState: skyreyChainDataState(profile),
    networkState: profile,
    testCoinLabel: 'NON_PRODUCTION_TEST_COINS',
  });
}

export function wrapSkyreyChainPublic<T>(profile: SkyreyTradingProfile, data: T): SkyreyChainPublicEnvelope<T> {
  return Object.freeze({
    state: skyreyChainPublicState(profile),
    data,
  });
}

function emptySnapshot(profile: SkyreyTradingProfile): SkyreyChainPublicSnapshot {
  return Object.freeze({
    tradingProfile: profile,
    assetId: 'SKYREY_COIN',
    tickerStatus: 'NOT_ASSIGNED',
    supply: Object.freeze({
      genesis: '0',
      issued: '0',
      burned: '0',
      circulating: '0',
      locked: '0',
      reconciliation: 'EXACT',
    }),
    epochs: Object.freeze([]),
    settlementRoots: Object.freeze({}),
    voucherKeyCertsByEpoch: Object.freeze({}),
    spentSerialDigests: new Set<string>(),
    authorityPublicKeysHex: Object.freeze([]),
    evidenceAnchorsByTxId: Object.freeze({}),
    markets: Object.freeze([]),
  });
}

export type SkyreyChainRouteResult =
  | Readonly<{ readonly status: 200; readonly body: SkyreyChainPublicEnvelope<unknown> }>
  | Readonly<{ readonly status: 404; readonly body: SkyreyChainPublicEnvelope<{ readonly error: 'NOT_FOUND' }> }>;

export function dispatchSkyreyChainHttp(input: {
  readonly method: 'GET';
  readonly path: string;
  readonly snapshot?: SkyreyChainPublicSnapshot;
}): SkyreyChainRouteResult {
  const profile = input.snapshot?.tradingProfile ?? 'simulation';
  const snapshot = input.snapshot ?? emptySnapshot(profile);
  const notFound = (): SkyreyChainRouteResult => ({
    status: 404,
    body: wrapSkyreyChainPublic(profile, { error: 'NOT_FOUND' }),
  });

  if (input.method !== 'GET') {
    return notFound();
  }

  if (input.path === '/v1/skyrey/asset') {
    return {
      status: 200,
      body: wrapSkyreyChainPublic(profile, {
        asset_id: snapshot.assetId,
        ticker_status: snapshot.tickerStatus,
        supply: snapshot.supply,
        legal_review_state: 'RESEARCH_REQUIRED',
      }),
    };
  }

  if (input.path === '/v1/skyrey/epochs') {
    return {
      status: 200,
      body: wrapSkyreyChainPublic(profile, {
        items: snapshot.epochs,
        legal_review_state: 'RESEARCH_REQUIRED',
      }),
    };
  }

  const epochMatch = input.path.match(/^\/v1\/skyrey\/epochs\/(\d+)$/);
  if (epochMatch) {
    const epoch = epochMatch[1]!;
    const row = snapshot.epochs.find((item) => item.epoch === epoch);
    if (!row) {
      return notFound();
    }
    return { status: 200, body: wrapSkyreyChainPublic(profile, row) };
  }

  const settlementMatch = input.path.match(/^\/v1\/skyrey\/settlement-roots\/(\d+)$/);
  if (settlementMatch) {
    const epoch = settlementMatch[1]!;
    const row = snapshot.settlementRoots[epoch];
    if (!row) {
      return notFound();
    }
    return {
      status: 200,
      body: wrapSkyreyChainPublic(profile, {
        epoch,
        settlement_root_hex: row.root_hex,
        anchor_tx_id: row.anchor_tx_id,
        legal_review_state: 'RESEARCH_REQUIRED',
      }),
    };
  }

  const voucherKeysMatch = input.path.match(/^\/v1\/skyrey\/vouchers\/keys\/(\d+)$/);
  if (voucherKeysMatch) {
    const epoch = voucherKeysMatch[1]!;
    return {
      status: 200,
      body: wrapSkyreyChainPublic(profile, {
        epoch,
        key_certificates_hex: snapshot.voucherKeyCertsByEpoch[epoch] ?? [],
        legal_review_state: 'RESEARCH_REQUIRED',
      }),
    };
  }

  const spentMatch = input.path.match(/^\/v1\/skyrey\/vouchers\/spent\/([0-9a-fA-F]{64})$/);
  if (spentMatch) {
    const digest = spentMatch[1]!.toLowerCase();
    const spent = snapshot.spentSerialDigests.has(digest);
    return {
      status: 200,
      body: wrapSkyreyChainPublic(profile, {
        serial_digest_hex: digest,
        spent,
        legal_review_state: 'RESEARCH_REQUIRED',
      }),
    };
  }

  if (input.path === '/v1/skyrey/authorities') {
    return {
      status: 200,
      body: wrapSkyreyChainPublic(profile, {
        settlement_authority_public_keys_hex: snapshot.authorityPublicKeysHex,
        legal_review_state: 'RESEARCH_REQUIRED',
      }),
    };
  }

  const anchorMatch = input.path.match(/^\/v1\/skyrey\/anchors\/([^/]+)$/);
  if (anchorMatch) {
    const txId = anchorMatch[1]!;
    const payload = snapshot.evidenceAnchorsByTxId[txId];
    if (!payload) {
      return notFound();
    }
    return {
      status: 200,
      body: wrapSkyreyChainPublic(profile, {
        tx_id: txId,
        evidence_anchor: payload,
        legal_review_state: 'RESEARCH_REQUIRED',
      }),
    };
  }

  if (input.path === '/v1/skyrey/markets') {
    return {
      status: 200,
      body: wrapSkyreyChainPublic(profile, {
        markets: snapshot.markets,
        testnet_only: true,
        legal_review_state: 'RESEARCH_REQUIRED',
      }),
    };
  }

  return notFound();
}

export function skyreyChainCanonicalBody(result: SkyreyChainRouteResult): string {
  return canonicalJsonStringify(result.body);
}

export const SKYREY_CHAIN_PUBLIC_ROUTE_PREFIXES = Object.freeze([
  '/v1/skyrey/asset',
  '/v1/skyrey/epochs',
  '/v1/skyrey/settlement-roots/',
  '/v1/skyrey/vouchers/keys/',
  '/v1/skyrey/vouchers/spent/',
  '/v1/skyrey/authorities',
  '/v1/skyrey/anchors/',
  '/v1/skyrey/markets',
] as const);