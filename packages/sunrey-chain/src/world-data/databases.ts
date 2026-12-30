/**
 * Open databases compiled into the repository, one folder per coin under
 * `open-databases/`. They are published as files rather than live feeds, so
 * the network records them once, when it first starts, and needs no outside
 * connection to do it.
 *
 * `compile-databases.ts` makes the files. Each is pinned by the publisher's
 * commit and a SHA-256, and carries the Merkle roots a new network anchors.
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

import { toExactDecimal } from './canonical.ts';
import { SOURCES } from './catalog.ts';
import type { WorldDataStore } from './store.ts';
import type { CoinDomain, ParsedRecord, Source } from './types.ts';

export const DATABASE_FOLDER = new URL('../../open-databases/', import.meta.url);

export type OpenDatabase = {
  readonly datasetId: string;
  readonly sourceId: string;
  readonly coinDomain: CoinDomain;
  readonly title: string;
  readonly file: string;
  /** Of the decompressed file. */
  readonly sha256: string;
  readonly records: number;
  readonly upstream: { readonly repository: string; readonly commit: string; readonly path: string };
  readonly sourceUrl: string;
  readonly indicators: readonly { readonly id: string; readonly unit: string | null }[];
  readonly compiledAt: string;
  /** What a new network anchors for this file, in order. */
  readonly merkleRoots: readonly string[];
};

const CC0 = { licenseId: 'CC0-1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };
const CC_BY = { licenseId: 'CC-BY-4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' };
const US_PUBLIC_DOMAIN = { licenseId: 'US-PUBLIC-DOMAIN', licenseUrl: 'https://www.usa.gov/government-works' };
const UNLICENSE = { licenseId: 'UNLICENSE', licenseUrl: 'https://unlicense.org/' };
const MIT = { licenseId: 'MIT', licenseUrl: 'https://opensource.org/license/mit' };

function source(
  id: string,
  publisher: string,
  licence: { readonly licenseId: string; readonly licenseUrl: string },
  caveat: string,
): Source {
  return Object.freeze({ id, publisher, host: 'github.com', ...licence, attribution: `${publisher} (${licence.licenseId})`, caveat });
}

/** Sources that exist only as compiled files. The World Bank is already in `SOURCES`. */
const FILE_SOURCES: readonly Source[] = Object.freeze([
  source('github-innovation-graph', 'GitHub Innovation Graph', CC0, 'Counts activity on GitHub only. Location is estimated from where people connect.'),
  source('ror', 'Research Organization Registry', CC0, 'A register of organisations, not a measure of their quality.'),
  source('university-domains', 'University Domains List', MIT, 'Kept by volunteers. Inclusion is not accreditation.'),
  source('jhu-csse', 'Johns Hopkins University CSSE, COVID-19 Data Repository', CC_BY, 'Reported cases and deaths only. Reporting stopped in 2023 and differed between countries.'),
  source('cdc-flusight', 'CDC FluSight, hospital admissions', MIT, 'Recent weeks are revised. Reporting was not always mandatory.'),
  source('us-bls-history', 'U.S. Bureau of Labor Statistics', US_PUBLIC_DOMAIN, 'Annual averages. Definitions changed in some years.'),
  source('us-census-income', 'U.S. Census Bureau', US_PUBLIC_DOMAIN, 'Income limits in current dollars, not adjusted for inflation.'),
  source('ourairports', 'OurAirports', UNLICENSE, 'Kept by volunteers. Not for navigation.'),
  source('wri-power-plants', 'World Resources Institute, Global Power Plant Database', CC_BY, 'Last released in 2021. Newer plants are missing.'),
  source('nasa-gistemp', 'NASA Goddard Institute for Space Studies', US_PUBLIC_DOMAIN, 'Difference from the 1951-1980 average, not a temperature.'),
  source('noaa-gml-history', 'NOAA Global Monitoring Laboratory', US_PUBLIC_DOMAIN, 'The latest months are preliminary.'),
  source('us-eia-history', 'U.S. Energy Information Administration', US_PUBLIC_DOMAIN, 'Past spot prices for reference. Not a quote.'),
  source('us-fed-history', 'Board of Governors of the Federal Reserve System', US_PUBLIC_DOMAIN, 'Past averages for reference. Not a quote. Some currencies are quoted in dollars per unit.'),
  source('us-bea-history', 'U.S. Bureau of Economic Analysis', US_PUBLIC_DOMAIN, 'Seasonally adjusted at annual rates, and revised.'),
  source('global-carbon-budget', 'Global Carbon Budget, via Our World in Data', CC_BY, 'Fossil fuels and industry only. Excludes land-use change.'),
  source('eea-ets', 'European Environment Agency, EU Emissions Trading System', CC_BY, 'Stationary installations only. The system\'s scope has changed over time.'),
  source('cisa-dotgov', 'U.S. Cybersecurity and Infrastructure Security Agency, .gov registry', CC0, 'Registered domains, including unused ones. Contact emails are left out.'),
  source('cisa-kev', 'U.S. Cybersecurity and Infrastructure Security Agency, Known Exploited Vulnerabilities', CC0, 'Lists only vulnerabilities known to have been exploited.'),
  source('open-civic-data', 'Open Civic Data', CC0, 'Kept by volunteers. Coverage differs by country, and precincts and wards are left out.'),
  source('dataportals', 'Open Knowledge Foundation, DataPortals', { licenseId: 'PDDL-1.0', licenseUrl: 'https://opendatacommons.org/licenses/pddl/1-0/' }, 'Kept by volunteers. Some portals have closed.'),
  source('digital-public-goods', 'Digital Public Goods Alliance', UNLICENSE, 'A 2024 snapshot of the registry.'),
]);

export const DATABASE_SOURCES: readonly Source[] = Object.freeze([
  ...FILE_SOURCES,
  ...SOURCES.filter((s) => s.id === 'world-bank-wdi'),
]);

export function databaseSource(id: string): Source {
  const found = DATABASE_SOURCES.find((s) => s.id === id);
  if (found === undefined) throw new Error(`database source ${id} is not described`);
  return found;
}

export function readDatabases(folder: URL = DATABASE_FOLDER): readonly OpenDatabase[] {
  return JSON.parse(readFileSync(new URL('manifest.json', folder), 'utf8')) as OpenDatabase[];
}

/** Rows are `indicator, subject id, subject name, time, value, text`, separated by tabs. */
export function parseDatabase(database: Pick<OpenDatabase, 'indicators' | 'sourceUrl'>, text: string): readonly ParsedRecord[] {
  return text.split('\n').flatMap((line): readonly ParsedRecord[] => {
    if (line === '') return [];
    const [index, id, name, time, value, note] = line.split('\t');
    const indicator = database.indicators[Number(index)];
    if (indicator === undefined || id === undefined || name === undefined || time === undefined || note === undefined) {
      throw new Error('malformed database row');
    }
    const exact = value === '' ? null : toExactDecimal(value);
    if (value !== '' && exact === null) throw new Error(`malformed database value ${value}`);
    return [
      {
        recordId: `${indicator.id}/${id}/${time}`,
        subject: { id, name },
        indicator: indicator.id,
        observedAt: `${time}T00:00:00.000Z`,
        value: exact,
        unit: exact === null ? null : indicator.unit,
        text: note === '' ? null : note,
        sourceUrl: database.sourceUrl,
      },
    ];
  });
}

/** Refuses a file that is not exactly the one the manifest describes. */
export function loadDatabase(database: OpenDatabase, folder: URL = DATABASE_FOLDER): readonly ParsedRecord[] {
  const bytes = brotliDecompressSync(readFileSync(new URL(database.file, folder)));
  if (createHash('sha256').update(bytes).digest('hex') !== database.sha256) {
    throw new Error(`${database.file} does not match its manifest`);
  }
  const records = parseDatabase(database, bytes.toString('utf8'));
  if (records.length !== database.records) throw new Error(`${database.file} has ${records.length} records, not ${database.records}`);
  return records;
}

/**
 * Seals the next database this store has not recorded yet, or returns null.
 * The compile time stands in for the fetch time, so every new network gets
 * identical records and roots.
 */
export function importNextDatabase(
  store: WorldDataStore,
  databases: readonly OpenDatabase[],
  folder: URL = DATABASE_FOLDER,
): { readonly database: OpenDatabase; readonly recorded: number } | null {
  const done = new Map(store.statuses().map((s) => [s.datasetId, s.lastSuccessMs]));
  const database = databases.find((d) => (done.get(d.datasetId) ?? 0) < Date.parse(d.compiledAt));
  if (database === undefined) return null;
  const batches = store.ingest(
    database,
    databaseSource(database.sourceId).licenseId,
    loadDatabase(database, folder),
    Date.parse(database.compiledAt),
  );
  return { database, recorded: batches.reduce((sum, b) => sum + b.leafCount, 0) };
}
