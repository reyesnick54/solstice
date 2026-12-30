/**
 * Compiles the open databases in `databases.ts` from local clones of the
 * publishers' repositories:
 *
 *   node --experimental-strip-types compile-databases.ts <folder of clones>
 *
 * It reads files only and never connects to anything. Contact details and
 * personal names in the originals are not copied.
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

import { toExactDecimal } from './canonical.ts';
import { DATABASE_FOLDER, databaseSource, parseDatabase, type OpenDatabase } from './databases.ts';
import { cleanText } from './parsers.ts';
import { WorldDataStore } from './store.ts';
import type { CoinDomain } from './types.ts';

type Row = Readonly<Record<string, string>>;
type Entry = { readonly i?: number; readonly id: string; readonly name: string; readonly time: string | null; readonly value?: string | undefined; readonly text?: string | undefined };
type Definition = {
  readonly datasetId: string;
  readonly sourceId: string;
  readonly coinDomain: CoinDomain;
  readonly title: string;
  /** GitHub repository, and the folder it was cloned into. */
  readonly repository: string;
  readonly clone: string;
  readonly path: string;
  readonly sourceUrl: string;
  readonly indicators: readonly (readonly [id: string, unit: string | null])[];
  readonly entries: (read: (path: string) => readonly Row[], snapshot: string) => readonly Entry[];
};

const [S, M, K] = ['SUNREY_COIN', 'MOONREY_COIN', 'SKYREY_COIN'] as const;
const FOLDER: Readonly<Record<CoinDomain, string>> = { SUNREY_COIN: 'sunrey', MOONREY_COIN: 'moonrey', SKYREY_COIN: 'skyrey' };

/** RFC 4180: quoted fields may hold commas, quotes and line breaks. */
export function parseCsv(text: string): readonly Row[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const body = text.replace(/^\ufeff/, '');
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i]!;
    if (quoted) {
      if (c !== '"') field += c;
      else if (body[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field !== '' || row.length > 0) rows.push([...row, field]);
  const header = rows.shift() ?? [];
  return rows.filter((r) => r.length > 1 || r[0] !== '').map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

const endOfMonth = (year: number, month: number): string => new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
const monthEnd = (date: string): string => endOfMonth(Number(date.slice(0, 4)), Number(date.slice(5, 7)));
const yearEnd = (year: string): string => `${year}-12-31`;

function worldBank(coinDomain: CoinDomain, name: string, title: string, codes: readonly (readonly [string, string])[]): Definition {
  return {
    datasetId: `world-bank-history-${name}`, sourceId: 'world-bank-wdi', coinDomain, title,
    repository: 'datasets/world-development-indicators', clone: 'world-development-indicators', path: 'indicators',
    sourceUrl: 'https://databank.worldbank.org/source/world-development-indicators', indicators: codes,
    entries: (read) => codes.flatMap(([code], i) =>
      read(`indicators/${code.toLowerCase()}/data.csv`).map((r) => ({ i, id: r['Country Code']!, name: r['Country Name']!, time: yearEnd(r['Year']!), value: r['Value'] }))),
  };
}

function prices(datasetId: string, title: string, repository: string, path: string, indicator: string, unit: string, sourceUrl: string): Definition {
  return {
    datasetId, sourceId: 'us-eia-history', coinDomain: M, title, repository, clone: repository.split('/')[1]!, path, sourceUrl, indicators: [[indicator, unit]],
    entries: (read) => read(path).map((r) => ({ id: 'WLD', name: 'World', time: r['Date']!, value: r['Price'] })),
  };
}

const DEFINITIONS: readonly Definition[] = [
  // SunRey Coin: people, work, education and health.
  worldBank(S, 'people', 'People, health, education and income since 1960', [
    ['SP.POP.TOTL', 'people'], ['SP.DYN.LE00.IN', 'years'], ['SH.DYN.MORT', 'per 1,000 live births'], ['SE.ADT.LITR.ZS', '% of adults'],
    ['SE.SEC.ENRR', '% gross'], ['SE.TER.ENRR', '% gross'], ['SL.UEM.TOTL.ZS', '% of labour force'], ['NY.GDP.PCAP.CD', 'current US$'],
  ]),
  {
    datasetId: 'research-organisations', sourceId: 'ror', coinDomain: S, title: 'Research and education organisations worldwide',
    repository: 'ror-community/ror-data', clone: 'rorlist', path: 'v2.17-2026-12-14-ror-data.zip', sourceUrl: 'https://ror.org/', indicators: [['registry.research_organisation', null]],
    entries: (read, snapshot) => read('../ror/v2.17-2026-12-14-ror-data.csv').filter((r) => r['status'] === 'active').map((r) => ({
      id: r['id']!.replace('https://ror.org/', 'ror:'), name: r['names.types.ror_display']!, time: snapshot,
      text: `${r['types']}; ${r['locations.geonames_details.country_name']}`,
    })),
  },
  {
    datasetId: 'universities', sourceId: 'university-domains', coinDomain: S, title: 'Universities worldwide',
    repository: 'Hipo/university-domains-list', clone: 'university-domains-list', path: 'world_universities_and_domains.json', sourceUrl: 'https://github.com/Hipo/university-domains-list', indicators: [['registry.university', null]],
    entries: (read, snapshot) => read('world_universities_and_domains.json').map((r) => ({ id: `domain:${r['domains']!.split(',')[0]}`, name: r['name']!, time: snapshot, text: r['country'] })),
  },
  {
    datasetId: 'software-development', sourceId: 'github-innovation-graph', coinDomain: S, title: 'Software developers, projects and contributions by economy',
    repository: 'github/innovationgraph', clone: 'innovationgraph', path: 'data', sourceUrl: 'https://innovationgraph.github.com/',
    indicators: [['software.developers', 'accounts'], ['software.git_pushes', 'pushes'], ['software.repositories', 'repositories'], ['software.organisations', 'accounts']],
    entries: (read) => [['developers', 'developers'], ['git_pushes', 'git_pushes'], ['repositories', 'repositories'], ['organizations', 'organizations']].flatMap(([file, column], i) =>
      read(`data/${file}.csv`).map((r) => ({ i, id: `iso2:${r['iso2_code']}`, name: r['iso2_code']!, time: endOfMonth(Number(r['year']), Number(r['quarter']) * 3), value: r[column!] }))),
  },
  {
    datasetId: 'covid-19-history', sourceId: 'jhu-csse', coinDomain: S, title: 'COVID-19 cases and deaths at each month end, 2020-2023',
    repository: 'datasets/covid-19', clone: 'covid-19', path: 'data/countries-aggregated.csv', sourceUrl: 'https://github.com/CSSEGISandData/COVID-19',
    indicators: [['health.covid19.cases_total', 'cases'], ['health.covid19.deaths_total', 'deaths']],
    entries: (read) => read('data/countries-aggregated.csv').filter((r) => r['Date'] === monthEnd(r['Date']!)).flatMap((r) =>
      ['Confirmed', 'Deaths'].map((c, i) => ({ i, id: `jhu:${r['Country']}`, name: r['Country']!, time: r['Date']!, value: r[c] }))),
  },
  {
    datasetId: 'us-flu-admissions', sourceId: 'cdc-flusight', coinDomain: S, title: 'U.S. weekly influenza hospital admissions by state',
    repository: 'cdcepi/FluSight-forecast-hub', clone: 'FluSight-forecast-hub', path: 'target-data/target-hospital-admissions.csv', sourceUrl: 'https://github.com/cdcepi/FluSight-forecast-hub',
    indicators: [['health.influenza.hospital_admissions', 'patients']],
    entries: (read) => read('target-data/target-hospital-admissions.csv').map((r) => ({ id: `us-fips:${r['location']}`, name: r['location_name']!, time: r['date']!, value: r['value'] })),
  },
  {
    datasetId: 'us-employment-history', sourceId: 'us-bls-history', coinDomain: S, title: 'U.S. employment and unemployment since 1941',
    repository: 'datasets/employment-us', clone: 'employment-us', path: 'data/aat1.csv', sourceUrl: 'https://www.bls.gov/cps/cpsaat01.htm',
    indicators: [['labour.labour_force', 'thousand people'], ['labour.employed', 'thousand people'], ['labour.unemployed', 'thousand people'], ['labour.unemployment_rate', '%']],
    entries: (read) => read('data/aat1.csv').flatMap((r) => ['labor_force', 'employed_total', 'unemployed', 'unemployed_percent'].map((c, i) => ({ i, id: 'USA', name: 'United States', time: yearEnd(r['year']!), value: r[c] }))),
  },
  {
    datasetId: 'us-household-income', sourceId: 'us-census-income', coinDomain: S, title: 'U.S. household income limits since 1967',
    repository: 'datasets/household-income-us-historical', clone: 'household-income-us-historical', path: 'data/household-income-us-historical.csv', sourceUrl: 'https://www.census.gov/data/tables/time-series/demo/income-poverty/historical-income-households.html',
    indicators: [['income.household.limit.lowest_fifth', 'current US$'], ['income.household.limit.second_fifth', 'current US$'], ['income.household.limit.third_fifth', 'current US$'], ['income.household.limit.fourth_fifth', 'current US$'], ['income.household.limit.top_5_percent', 'current US$']],
    entries: (read) => read('data/household-income-us-historical.csv').flatMap((r) => ['Lowest', 'Second', 'Third', 'Fourth', 'Top 5 percent'].map((c, i) => ({ i, id: 'USA', name: 'United States', time: yearEnd(r['Year']!), value: r[c] }))),
  },

  // MoonRey Coin: energy, trade, transport and the physical world.
  worldBank(M, 'production', 'Output, energy, food and forests since 1960', [
    ['NY.GDP.MKTP.CD', 'current US$'], ['EG.ELC.ACCS.ZS', '% of population'], ['EG.FEC.RNEW.ZS', '% of final energy use'], ['AG.PRD.FOOD.XD', 'index'], ['AG.LND.FRST.ZS', '% of land area'],
  ]),
  {
    datasetId: 'power-plants', sourceId: 'wri-power-plants', coinDomain: M, title: 'Power plants worldwide',
    repository: 'wri/global-power-plant-database', clone: 'global-power-plant-database', path: 'output_database/global_power_plant_database.csv', sourceUrl: 'https://datasets.wri.org/datasets/global-power-plant-database',
    indicators: [['energy.power_plant.capacity', 'MW']],
    // The release date: individual plants carry no common reference date.
    entries: (read) => read('output_database/global_power_plant_database.csv').map((r) => ({ id: `gppd:${r['gppd_idnr']}`, name: r['name']!, time: '2021-06-02', value: r['capacity_mw'], text: `${r['primary_fuel']}; ${r['country_long']}` })),
  },
  {
    datasetId: 'airports', sourceId: 'ourairports', coinDomain: M, title: 'Airports worldwide',
    repository: 'davidmegginson/ourairports-data', clone: 'ourairports-data', path: 'airports.csv', sourceUrl: 'https://ourairports.com/data/', indicators: [['transport.airport.elevation', 'ft']],
    entries: (read, snapshot) => read('airports.csv').filter((r) => /_airport$/.test(r['type']!)).map((r) => ({ id: `airport:${r['ident']}`, name: r['name']!, time: snapshot, value: r['elevation_ft'], text: `${r['type']!.replace('_', ' ')}; ${r['iso_country']}` })),
  },
  {
    datasetId: 'co2-emissions-history', sourceId: 'global-carbon-budget', coinDomain: M, title: 'Carbon dioxide emissions by country since 1750',
    repository: 'owid/co2-data', clone: 'co2-data', path: 'owid-co2-data.csv', sourceUrl: 'https://globalcarbonbudget.org/', indicators: [['emissions.co2.fossil_and_industry', 'million tonnes']],
    entries: (read) => read('owid-co2-data.csv').filter((r) => r['iso_code'] !== '' || r['country'] === 'World').map((r) => ({ id: r['iso_code'] || 'WLD', name: r['country']!, time: yearEnd(r['year']!), value: r['co2'] })),
  },
  {
    datasetId: 'eu-ets-emissions', sourceId: 'eea-ets', coinDomain: M, title: 'Verified industrial emissions under the EU trading system',
    repository: 'datasets/eu-emissions-trading-system', clone: 'eu-emissions-trading-system', path: 'data/eu-ets.csv', sourceUrl: 'https://www.eea.europa.eu/en/datahub/datahubitem-view/98f04097-26de-4fca-86c4-63834818c0c0', indicators: [['emissions.eu_ets.verified', 'tonnes CO2e']],
    entries: (read) => read('data/eu-ets.csv').filter((r) => r['citl_information'] === '2. Verified emissions' && r['main_activity_code'] === '20-99' && /^\d{4}$/.test(r['year']!)).map((r) => ({ id: `eu-ets:${r['country_code']}`, name: r['country_code']!, time: yearEnd(r['year']!), value: r['value'] })),
  },
  {
    datasetId: 'global-temperature-history', sourceId: 'nasa-gistemp', coinDomain: M, title: 'Global temperature anomaly by month since 1880',
    repository: 'datasets/global-temp', clone: 'global-temp', path: 'data/monthly.csv', sourceUrl: 'https://data.giss.nasa.gov/gistemp/', indicators: [['climate.temperature_anomaly', '°C']],
    entries: (read) => read('data/monthly.csv').filter((r) => r['Source'] === 'GISTEMP').map((r) => ({ id: 'WLD', name: 'World', time: monthEnd(r['Year']!), value: r['Mean'] })),
  },
  {
    datasetId: 'co2-concentration-history', sourceId: 'noaa-gml-history', coinDomain: M, title: 'Carbon dioxide in the air by month since 1958',
    repository: 'datasets/co2-ppm', clone: 'co2-ppm', path: 'data', sourceUrl: 'https://gml.noaa.gov/ccgg/trends/', indicators: [['climate.co2_concentration', 'ppm']],
    entries: (read) => [
      ...read('data/co2-mm-mlo.csv').map((r) => ({ id: 'noaa:MLO', name: 'Mauna Loa, Hawaii', time: monthEnd(r['Date']!), value: r['Average'] })),
      ...read('data/co2-mm-gl.csv').map((r) => ({ id: 'WLD', name: 'World', time: monthEnd(r['Date']!), value: r['Average'] })),
    ],
  },
  prices('brent-oil-history', 'Brent crude oil, daily since 1987', 'datasets/oil-prices', 'data/brent-daily.csv', 'commodity.oil.brent', 'US$ per barrel', 'https://www.eia.gov/dnav/pet/hist/RBRTED.htm'),
  prices('wti-oil-history', 'WTI crude oil, daily since 1986', 'datasets/oil-prices', 'data/wti-daily.csv', 'commodity.oil.wti', 'US$ per barrel', 'https://www.eia.gov/dnav/pet/hist/RWTCD.htm'),
  prices('henry-hub-gas-history', 'Henry Hub natural gas, daily since 1997', 'datasets/natural-gas', 'data/daily.csv', 'commodity.natural_gas.henry_hub', 'US$ per million Btu', 'https://www.eia.gov/dnav/ng/hist/rngwhhdD.htm'),
  {
    datasetId: 'exchange-rate-history', sourceId: 'us-fed-history', coinDomain: M, title: 'Dollar exchange rates, monthly since 1971',
    repository: 'datasets/exchange-rates', clone: 'exchange-rates', path: 'data/monthly.csv', sourceUrl: 'https://www.federalreserve.gov/releases/h10/', indicators: [['fx.h10.monthly_average', 'as published']],
    entries: (read) => read('data/monthly.csv').map((r) => ({ id: `h10:${r['Country']}`, name: r['Country']!, time: monthEnd(r['Date']!), value: r['Exchange rate'] })),
  },
  {
    datasetId: 'us-10-year-yield-history', sourceId: 'us-fed-history', coinDomain: M, title: 'U.S. 10-year government bond rate, monthly since 1953',
    repository: 'datasets/bond-yields-us-10y', clone: 'bond-yields-us-10y', path: 'data/monthly.csv', sourceUrl: 'https://www.federalreserve.gov/releases/h15/', indicators: [['rates.us_treasury_10_year', '%']],
    entries: (read) => read('data/monthly.csv').map((r) => ({ id: 'USA', name: 'United States', time: monthEnd(r['Date']!), value: r['Rate'] })),
  },
  {
    datasetId: 'us-gdp-history', sourceId: 'us-bea-history', coinDomain: M, title: 'U.S. gross domestic product, quarterly since 1947',
    repository: 'datasets/gdp-us', clone: 'gdp-us', path: 'data/quarter.csv', sourceUrl: 'https://www.bea.gov/data/gdp/gross-domestic-product', indicators: [['output.gdp.current', 'billion US$'], ['output.gdp.chained', 'billion chained US$']],
    entries: (read) => read('data/quarter.csv').flatMap((r) => ['level-current', 'level-chained'].map((c, i) => ({ i, id: 'USA', name: 'United States', time: endOfMonth(Number(r['date']!.slice(0, 4)), Number(r['date']!.slice(5, 7)) + 2), value: r[c] }))),
  },

  // SkyRey Coin: governments, public institutions and public money.
  worldBank(K, 'government', 'Tax, public spending, debt and parliaments since 1960', [
    ['GC.TAX.TOTL.GD.ZS', '% of GDP'], ['GC.XPN.TOTL.GD.ZS', '% of GDP'], ['GC.DOD.TOTL.GD.ZS', '% of GDP'], ['MS.MIL.XPND.GD.ZS', '% of GDP'], ['SG.GEN.PARL.ZS', '% of seats held by women'],
  ]),
  {
    datasetId: 'us-government-domains', sourceId: 'cisa-dotgov', coinDomain: K, title: 'U.S. government internet domains',
    repository: 'cisagov/dotgov-data', clone: 'dotgov-data', path: 'current-full.csv', sourceUrl: 'https://get.gov/about/data/', indicators: [['government.internet_domain', null]],
    entries: (read, snapshot) => read('current-full.csv').map((r) => ({ id: `domain:${r['Domain name']}`, name: r['Organization name']!, time: snapshot, text: `${r['Domain type']}; ${r['State']}` })),
  },
  {
    datasetId: 'known-exploited-vulnerabilities', sourceId: 'cisa-kev', coinDomain: K, title: 'Software flaws the U.S. government says are being exploited',
    repository: 'cisagov/kev-data', clone: 'kev-data', path: 'known_exploited_vulnerabilities.csv', sourceUrl: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog', indicators: [['public_notice.exploited_vulnerability', null]],
    entries: (read) => read('known_exploited_vulnerabilities.csv').map((r) => ({ id: r['cveID']!, name: r['vulnerabilityName']!, time: r['dateAdded']!, text: `${r['vendorProject']} ${r['product']}` })),
  },
  {
    datasetId: 'political-divisions', sourceId: 'open-civic-data', coinDomain: K, title: 'Countries, states, counties, districts and municipalities',
    repository: 'opencivicdata/ocd-division-ids', clone: 'ocd-division-ids', path: 'identifiers', sourceUrl: 'https://github.com/opencivicdata/ocd-division-ids', indicators: [['government.political_division', null]],
    entries: (read, snapshot) => read('identifiers/*.csv').flatMap((r) => {
      const type = r['id']!.split('/').at(-1)!.split(':')[0]!;
      return ['precinct', 'ward', 'council_district'].includes(type) ? [] : [{ id: r['id']!, name: r['name']!, time: snapshot, text: type.replaceAll('_', ' ') }];
    }),
  },
  {
    datasetId: 'open-data-portals', sourceId: 'dataportals', coinDomain: K, title: 'Public open-data portals worldwide',
    repository: 'okfn/dataportals.org', clone: 'dataportals.org', path: 'data/portals.csv', sourceUrl: 'https://dataportals.org/', indicators: [['transparency.open_data_portal', null]],
    entries: (read, snapshot) => read('data/portals.csv').map((r) => ({ id: `portal:${r['name']}`, name: r['title']!, time: snapshot, text: `${r['status']}; ${r['country']}` })),
  },
  {
    datasetId: 'digital-public-goods', sourceId: 'digital-public-goods', coinDomain: K, title: 'Registered digital public goods',
    repository: 'DPGAlliance/publicgoods-candidates', clone: 'publicgoods-candidates', path: 'digitalpublicgoods', sourceUrl: 'https://www.digitalpublicgoods.net/registry', indicators: [['transparency.digital_public_good', null]],
    entries: (read, snapshot) => read('digitalpublicgoods/*.json').map((r) => ({ id: `dpg:${r['_file']}`, name: r['name']!, time: snapshot })),
  },
];

/** Reads a CSV or JSON file, or every file a `*` matches, as rows of text. */
function reader(folder: string): (path: string) => readonly Row[] {
  const one = (path: string): readonly Row[] => {
    const text = readFileSync(join(folder, path), 'utf8');
    if (path.endsWith('.csv')) return parseCsv(text);
    const body = JSON.parse(text) as Record<string, unknown> | Record<string, unknown>[];
    const file = path.split('/').at(-1)!.replace('.json', '');
    return (Array.isArray(body) ? body : [body]).map((r) => ({ ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v ?? '')])), _file: file }));
  };
  return (path) => {
    if (!path.includes('*')) return one(path);
    const [parent, pattern] = [path.slice(0, path.lastIndexOf('/')), path.slice(path.lastIndexOf('/') + 1)];
    return readdirSync(join(folder, parent)).filter((f) => f.endsWith(pattern.slice(1))).sort().flatMap((f) => one(`${parent}/${f}`));
  };
}

function compile(definition: Definition, clones: string, compiledAt: string): OpenDatabase {
  const folder = join(clones, definition.clone);
  const git = (format: string): string => execFileSync('git', ['-C', folder, 'log', '-1', `--format=${format}`], { encoding: 'utf8' }).trim();
  const lines = new Map<string, string>();
  let skipped = 0;
  for (const entry of definition.entries(reader(folder), git('%cs'))) {
    const [id, name] = [cleanText(entry.id), cleanText(entry.name)];
    const raw = entry.value?.trim() ?? '';
    const value = toExactDecimal(raw) === null ? '' : raw;
    const measured = definition.indicators[entry.i ?? 0]![1] !== null;
    // A measure with no number is a gap in the original, unless the entry itself is the fact.
    if (id === null || name === null || entry.time === null || !/^\d{4}-\d{2}-\d{2}$/.test(entry.time) || (measured && value === '' && entry.text === undefined)) {
      skipped += 1;
      continue;
    }
    const line = [entry.i ?? 0, id, name, entry.time, value, cleanText(entry.text) ?? ''].join('\t');
    lines.set(`${entry.i ?? 0}\t${id}\t${entry.time}`, line);
  }
  const text = `${[...lines.values()].join('\n')}\n`;
  const file = `${FOLDER[definition.coinDomain]}/${definition.datasetId}.tsv.br`;
  mkdirSync(new URL(`${FOLDER[definition.coinDomain]}/`, DATABASE_FOLDER), { recursive: true });
  writeFileSync(new URL(file, DATABASE_FOLDER), brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24 } }));

  const base = { datasetId: definition.datasetId, sourceId: definition.sourceId, coinDomain: definition.coinDomain };
  const indicators = definition.indicators.map(([id, unit]) => ({ id, unit }));
  const records = parseDatabase({ indicators, sourceUrl: definition.sourceUrl }, text);
  const store = new WorldDataStore(':memory:');
  const batches = store.ingest(base, databaseSource(definition.sourceId).licenseId, records, Date.parse(compiledAt));
  store.close();
  console.log(`${file}: ${records.length} records, ${skipped} without a value left out`);
  return {
    ...base, title: definition.title, file, sha256: createHash('sha256').update(text).digest('hex'), records: records.length,
    upstream: { repository: `https://github.com/${definition.repository}`, commit: git('%H'), path: definition.path },
    sourceUrl: definition.sourceUrl, indicators, compiledAt, merkleRoots: batches.map((b) => b.merkleRoot),
  };
}

if (import.meta.main) {
  const clones = process.argv[2];
  if (clones === undefined) throw new Error('give the folder that holds the clones');
  const compiledAt = new Date().toISOString();
  const manifest = DEFINITIONS.map((definition) => compile(definition, resolve(clones), compiledAt));
  writeFileSync(new URL('manifest.json', DATABASE_FOLDER), `${JSON.stringify(manifest, null, 2)}\n`);
}
