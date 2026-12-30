/**
 * World data: public open-data observations, normalized and anchored on
 * SunRey Testnet-2 (ADR-0060).
 *
 * An observation says what a publisher reported. It is evidence, not a price,
 * a score or a reason to issue a coin.
 */

export const OBSERVATION_SCHEMA = 'sunrey.world.observation.v1' as const;

export type CoinDomain = 'SUNREY_COIN' | 'MOONREY_COIN' | 'SKYREY_COIN';

export const COIN_DOMAINS: readonly CoinDomain[] = Object.freeze([
  'SUNREY_COIN',
  'MOONREY_COIN',
  'SKYREY_COIN',
]);

/** Exact decimal: value = mantissa × 10^-scale. Never a binary float. */
export type ExactDecimal = { readonly mantissa: string; readonly scale: number };

export type Observation = {
  readonly schema: typeof OBSERVATION_SCHEMA;
  readonly coinDomain: CoinDomain;
  readonly sourceId: string;
  readonly datasetId: string;
  /** The publisher's identity for this record; stable across revisions. */
  readonly recordId: string;
  readonly subject: { readonly id: string; readonly name: string };
  readonly indicator: string;
  readonly observedAt: string;
  readonly value: ExactDecimal | null;
  readonly unit: string | null;
  readonly text: string | null;
  readonly sourceUrl: string;
  readonly licenseId: string;
  readonly fetchedAt: string;
  readonly revision: number;
  /** Content digest of the version this one replaces. */
  readonly supersedes: string | null;
};

/** What a parser produces; the pipeline adds provenance and revision. */
export type ParsedRecord = Pick<
  Observation,
  'recordId' | 'subject' | 'indicator' | 'observedAt' | 'value' | 'unit' | 'text' | 'sourceUrl'
>;

export type Dataset = {
  readonly sourceId: string;
  readonly datasetId: string;
  readonly coinDomain: CoinDomain;
  readonly title: string;
  readonly refreshMs: number;
  readonly url: (nowMs: number) => string;
  /** Most publishers send JSON; `text` hands the parser the raw body. */
  readonly format?: 'text';
  readonly parse: (body: unknown, nowMs: number) => readonly ParsedRecord[];
};

export type Source = {
  readonly id: string;
  readonly publisher: string;
  readonly host: string;
  readonly licenseId: string;
  readonly licenseUrl: string;
  readonly attribution: string;
  /** What a reader must know before relying on this source. */
  readonly caveat: string;
};
