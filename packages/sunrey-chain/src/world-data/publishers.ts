/**
 * Publishers reached through the shared connectors. Each entry was opened live
 * on 29 December 2026 and answered with current data in the shape read here.
 *
 * Rules (ADR-0060): official or primary publishers, no key, no personal data,
 * and a named open licence. Where a portal holds records about individuals or
 * addresses, the request asks the publisher for monthly totals only.
 *
 * `AWAITING_RIGHTS` lists publishers whose data works but whose reuse terms are
 * not confirmed. They have no datasets and no allowlisted host, so nothing can
 * be collected from them.
 */

import { parseCount, parseFdsnText, parseJsonStat, parseRows, select, type RowsSpec } from './connectors.ts';
import { cleanText } from './parsers.ts';
import type { CoinDomain, Dataset, Source } from './types.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const LICENCES = {
  'CC-BY-4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'CC0-1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  'OGL-UK-3.0': 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
  'ETALAB-2.0': 'https://www.etalab.gouv.fr/licence-ouverte-open-licence/',
  'US-PUBLIC-DOMAIN': 'https://www.usa.gov/government-copyright',
  'DL-DE-ZERO-2.0': 'https://www.govdata.de/dl-de/zero-2-0',
  'SG-ODL-1.0': 'https://data.gov.sg/open-data-licence',
  'NLOD-2.0': 'https://data.norge.no/nlod/en/2.0',
  'ODBL-1.0': 'https://opendatacommons.org/licenses/odbl/1-0/',
  'STATCAN-OPEN': 'https://www.statcan.gc.ca/en/reference/licence',
  'ESTAT-DASHBOARD-TERMS': 'https://dashboard.e-stat.go.jp/en/static/terms',
  'NEW-YORK-FED-TERMS': 'https://www.newyorkfed.org/privacy/termsofuse',
  'RIKSBANK-OPEN-DATA': 'https://www.riksbank.se/en-gb/about-the-riksbank/about-the-website/open-data--information-available-for-re-use/',
  'UA-OPEN-DATA': 'https://bank.gov.ua/open-data',
  'PDDL-1.0': 'https://opendatacommons.org/licenses/pddl/1-0/',
  'OGL-CALGARY': 'https://data.calgary.ca/d/Open-Data-Terms/u45n-7awa',
  'EDMONTON-OPEN-DATA-2.1': 'https://www.edmonton.ca/sites/default/files/public-files/assets/Web-version2.1-OpenDataAgreement.pdf',
  'OGL-WINNIPEG': 'https://data.winnipeg.ca/open-data-licence',
  /** Stated as "Public Domain" in the portal's own metadata. */
  'PUBLIC-DOMAIN': 'https://creativecommons.org/publicdomain/mark/1.0/',
  /** A dataset count is our own measurement of a public page, not the portal's content. */
  'OWN-MEASUREMENT': 'https://sunrey.xyz',
} as const;

type Place = { readonly id: string; readonly name: string };
const place = (id: string, name: string): Place => ({ id, name });
const day = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

const sources: Source[] = [];
const datasets: Dataset[] = [];

function publisher(
  source: { id: string; name: string; host: string; licence: keyof typeof LICENCES; caveat: string; /** Wording the publisher requires. */ credit?: string },
  entries: readonly Omit<Dataset, 'sourceId'>[],
): void {
  sources.push({
    id: source.id,
    publisher: source.name,
    host: source.host,
    licenseId: source.licence,
    licenseUrl: LICENCES[source.licence],
    attribution: source.credit ?? `${source.name} (${source.licence})`,
    caveat: source.caveat,
  });
  for (const entry of entries) datasets.push({ sourceId: source.id, ...entry });
}

const rows = (spec: RowsSpec): Pick<Dataset, 'parse'> => ({ parse: (body) => parseRows(body, spec) });

// ── MoonRey Coin: energy, water, weather, earth, trade and money ─────────────

const M: CoinDomain = 'MOONREY_COIN';
const GRID = 'Operational metering, later revised.';
const WEATHER = 'Raw station readings, not quality-controlled. Not a warning service.';

publisher({ id: 'energinet-dk', name: 'Energinet, Energi Data Service', host: 'api.energidataservice.dk', licence: 'CC-BY-4.0', caveat: GRID }, [
  {
    datasetId: 'dk-power-now', coinDomain: M, title: 'Denmark wind and solar output and grid carbon intensity', refreshMs: HOUR,
    url: () => 'https://api.energidataservice.dk/dataset/PowerSystemRightNow?limit=60',
    ...rows({
      rows: 'records.*', time: 'Minutes1UTC', timeFormat: 'utc', subject: place('DNK', 'Denmark'), sourceUrl: 'https://www.energidataservice.dk/',
      measures: [
        { field: 'SolarPower', indicator: 'electricity.generation.solar', unit: 'MW' },
        { field: 'OffshoreWindPower', indicator: 'electricity.generation.wind_offshore', unit: 'MW' },
        { field: 'OnshoreWindPower', indicator: 'electricity.generation.wind_onshore', unit: 'MW' },
        { field: 'CO2Emission', indicator: 'electricity.carbon_intensity', unit: 'gCO2/kWh' },
      ],
    }),
  },
]);

publisher({ id: 'odre-fr', name: 'RTE and partners, Open Data Réseaux Énergies', host: 'odre.opendatasoft.com', licence: 'ETALAB-2.0', caveat: GRID }, [
  {
    datasetId: 'fr-eco2mix', coinDomain: M, title: 'France electricity demand and generation', refreshMs: HOUR,
    url: () => 'https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/eco2mix-national-tr/records?limit=100&order_by=date_heure%20desc&where=consommation%20is%20not%20null&select=date_heure,consommation,nucleaire,eolien,solaire',
    ...rows({
      rows: 'results.*', time: 'date_heure', timeFormat: 'iso', subject: place('FRA', 'France'), sourceUrl: 'https://odre.opendatasoft.com/explore/dataset/eco2mix-national-tr/',
      measures: [
        { field: 'consommation', indicator: 'electricity.demand', unit: 'MW' },
        { field: 'nucleaire', indicator: 'electricity.generation.nuclear', unit: 'MW' },
        { field: 'eolien', indicator: 'electricity.generation.wind', unit: 'MW' },
        { field: 'solaire', indicator: 'electricity.generation.solar', unit: 'MW' },
      ],
    }),
  },
]);

publisher({ id: 'elia-be', name: 'Elia, Belgian grid operator', host: 'opendata.elia.be', licence: 'CC-BY-4.0', caveat: GRID }, [
  {
    datasetId: 'be-grid-load', coinDomain: M, title: 'Belgium measured grid load', refreshMs: HOUR,
    url: () => 'https://opendata.elia.be/api/explore/v2.1/catalog/datasets/ods002/records?limit=100&order_by=datetime%20desc&where=measured%20is%20not%20null&select=datetime,measured',
    ...rows({ rows: 'results.*', time: 'datetime', timeFormat: 'iso', subject: place('BEL', 'Belgium'), sourceUrl: 'https://opendata.elia.be/explore/dataset/ods002/', measures: [{ field: 'measured', indicator: 'electricity.demand', unit: 'MW' }] }),
  },
]);

publisher({ id: 'nve-no', name: 'Norwegian Water Resources and Energy Directorate', host: 'biapi.nve.no', licence: 'NLOD-2.0', caveat: 'Weekly, published each Wednesday.' }, [
  {
    datasetId: 'no-reservoirs', coinDomain: M, title: 'Norway hydropower reservoir filling', refreshMs: DAY,
    url: () => 'https://biapi.nve.no/magasinstatistikk/api/Magasinstatistikk/HentOffentligDataSisteUke',
    ...rows({
      rows: '*', time: 'dato_Id', timeFormat: 'date', key: ['omrType', 'omrnr'], subject: place('NOR', 'Norway'), sourceUrl: 'https://www.nve.no/energi/analyser-og-statistikk/magasinstatistikk/',
      measures: [
        { field: 'fyllingsgrad', indicator: 'hydropower.reservoir_filling', unit: 'share of capacity' },
        { field: 'fylling_TWh', indicator: 'hydropower.reservoir_energy', unit: 'TWh' },
      ],
    }),
  },
]);

publisher({ id: 'ea-england', name: 'Environment Agency, England', host: 'environment.data.gov.uk', licence: 'OGL-UK-3.0', caveat: WEATHER }, [
  {
    datasetId: 'england-water-levels', coinDomain: M, title: 'England river, tide and rain gauge readings', refreshMs: DAY,
    // Thousands of gauges answer at once, so one reading a day keeps the store small.
    url: () => 'https://environment.data.gov.uk/flood-monitoring/data/readings?latest&_limit=5000',
    ...rows({ rows: 'items.*', time: 'dateTime', timeFormat: 'iso', subject: { idField: 'measure', nameField: 'measure', prefix: '' }, sourceUrl: 'https://environment.data.gov.uk/flood-monitoring/doc/reference', measures: [{ field: 'value', indicator: 'water.gauge_reading', unit: null }] }),
  },
]);

publisher({ id: 'hubeau-fr', name: "Hub'Eau, French water information system", host: 'hubeau.eaufrance.fr', licence: 'ETALAB-2.0', caveat: WEATHER }, [
  {
    datasetId: 'fr-river-heights', coinDomain: M, title: 'France river heights', refreshMs: DAY,
    url: () => 'https://hubeau.eaufrance.fr/api/v2/hydrometrie/observations_tr?size=5000',
    ...rows({ rows: 'data.*', time: 'date_obs', timeFormat: 'iso', where: { grandeur_hydro: 'H' }, subject: { idField: 'code_station', nameField: 'code_station', prefix: 'hubeau:' }, sourceUrl: 'https://hubeau.eaufrance.fr/page/api-hydrometrie', measures: [{ field: 'resultat_obs', indicator: 'water.river_height', unit: 'mm' }] }),
  },
]);

publisher({ id: 'pegelonline-de', name: 'German Federal Waterways Administration, PEGELONLINE', host: 'www.pegelonline.wsv.de', licence: 'DL-DE-ZERO-2.0', caveat: WEATHER }, [
  {
    datasetId: 'de-rhine-level', coinDomain: M, title: 'German waterway gauge level', refreshMs: HOUR,
    url: () => 'https://www.pegelonline.wsv.de/webservices/rest-api/v2/stations/593647aa-9fea-43ec-a7d6-6476a76ae868/W/currentmeasurement.json',
    ...rows({ rows: '', time: 'timestamp', timeFormat: 'iso', subject: place('pegelonline:593647aa-9fea-43ec-a7d6-6476a76ae868', 'PEGELONLINE gauge 593647aa'), sourceUrl: 'https://www.pegelonline.wsv.de/', measures: [{ field: 'value', indicator: 'water.river_height', unit: 'cm' }] }),
  },
]);

publisher({ id: 'noaa-coops', name: 'NOAA Tides and Currents', host: 'api.tidesandcurrents.noaa.gov', licence: 'US-PUBLIC-DOMAIN', caveat: WEATHER }, [
  {
    datasetId: 'us-tide-san-francisco', coinDomain: M, title: 'San Francisco water level', refreshMs: HOUR,
    url: () => 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?date=latest&station=9414290&product=water_level&datum=MLLW&units=metric&time_zone=gmt&format=json',
    ...rows({ rows: 'data.*', time: 't', timeFormat: 'utc', subject: place('noaa-coops:9414290', 'San Francisco'), sourceUrl: 'https://tidesandcurrents.noaa.gov/stationhome.html?id=9414290', measures: [{ field: 'v', indicator: 'ocean.water_level', unit: 'm above MLLW' }] }),
  },
]);

publisher({ id: 'noaa-swpc', name: 'NOAA Space Weather Prediction Center', host: 'services.swpc.noaa.gov', licence: 'US-PUBLIC-DOMAIN', caveat: 'Not a warning service.' }, [
  {
    datasetId: 'solar-radio-flux', coinDomain: M, title: 'Solar radio flux at 10.7 cm', refreshMs: 6 * HOUR,
    url: () => 'https://services.swpc.noaa.gov/products/summary/10cm-flux.json',
    ...rows({ rows: '*', time: 'time_tag', timeFormat: 'utc', subject: place('sun', 'Sun'), sourceUrl: 'https://www.swpc.noaa.gov/phenomena/f107-cm-radio-emissions', measures: [{ field: 'flux', indicator: 'space_weather.f10_7', unit: 'solar flux units' }] }),
  },
]);

publisher({ id: 'us-nws', name: 'U.S. National Weather Service', host: 'api.weather.gov', licence: 'US-PUBLIC-DOMAIN', caveat: WEATHER }, [
  {
    datasetId: 'us-weather-new-york', coinDomain: M, title: 'New York air temperature', refreshMs: HOUR,
    url: () => 'https://api.weather.gov/stations/KNYC/observations?limit=100',
    ...rows({ rows: 'features.*', time: 'properties.timestamp', timeFormat: 'iso', subject: place('nws:KNYC', 'New York City, Central Park'), sourceUrl: 'https://www.weather.gov/', measures: [{ field: 'properties.temperature.value', indicator: 'weather.air_temperature', unit: '°C' }] }),
  },
]);

publisher({ id: 'dmi-dk', name: 'Danish Meteorological Institute', host: 'opendataapi.dmi.dk', licence: 'CC-BY-4.0', caveat: WEATHER }, [
  {
    datasetId: 'dk-weather-copenhagen', coinDomain: M, title: 'Copenhagen air temperature', refreshMs: HOUR,
    url: () => 'https://opendataapi.dmi.dk/v2/metObs/collections/observation/items?limit=300&parameterId=temp_dry&stationId=06180',
    ...rows({ rows: 'features.*', time: 'properties.observed', timeFormat: 'iso', subject: place('dmi:06180', 'Copenhagen Airport'), sourceUrl: 'https://opendatadocs.dmi.govcloud.dk/', measures: [{ field: 'properties.value', indicator: 'weather.air_temperature', unit: '°C' }] }),
  },
]);

publisher({ id: 'nea-sg', name: 'National Environment Agency, Singapore', host: 'api-open.data.gov.sg', licence: 'SG-ODL-1.0', caveat: 'A 24-hour index, not a health instruction.' }, [
  {
    datasetId: 'sg-air-quality', coinDomain: M, title: 'Singapore air quality by region', refreshMs: HOUR,
    url: () => 'https://api-open.data.gov.sg/v2/real-time/api/psi',
    ...rows({
      rows: 'data.items.*', time: 'timestamp', timeFormat: 'iso', subject: place('SGP', 'Singapore'), sourceUrl: 'https://www.nea.gov.sg/',
      measures: ['north', 'south', 'east', 'west', 'central'].map((region) => ({ field: `readings.psi_twenty_four_hourly.${region}`, indicator: `air_quality.psi_24h.${region}`, unit: 'PSI' })),
    }),
  },
]);

publisher({ id: 'nasa-power', name: 'NASA POWER', host: 'power.larc.nasa.gov', licence: 'US-PUBLIC-DOMAIN', caveat: 'Modelled from satellite data, not measured at a station.' }, [
  {
    datasetId: 'riyadh-temperature', coinDomain: M, title: 'Riyadh daily mean temperature', refreshMs: DAY,
    // The newest days are published as missing values.
    url: (nowMs) => `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M&community=RE&longitude=46.7&latitude=24.7&start=${day(nowMs - 365 * DAY).replaceAll('-', '')}&end=${day(nowMs - 3 * DAY).replaceAll('-', '')}&format=JSON`,
    ...rows({ rows: 'properties.parameter.T2M.@', time: 'key', timeFormat: 'ymd', missing: '-999.0', subject: place('geo:24.7,46.7', 'Riyadh'), sourceUrl: 'https://power.larc.nasa.gov/', measures: [{ field: 'value', indicator: 'weather.air_temperature_daily_mean', unit: '°C' }] }),
  },
]);

const quakes = (id: string, name: string, host: string, datasetId: string, title: string, sourceUrl: string): void =>
  publisher({ id, name, host, licence: 'CC-BY-4.0', caveat: 'Automatic solutions are revised. Not a warning service.' }, [
    {
      datasetId, coinDomain: M, title, refreshMs: HOUR, format: 'text',
      url: (nowMs) => `https://${host}/fdsnws/event/1/query?format=text&limit=1000&minmagnitude=2&starttime=${day(nowMs - 30 * DAY)}`,
      parse: (body) => parseFdsnText(body, sourceUrl),
    },
  ]);
quakes('ingv-it', 'INGV, Italian National Institute of Geophysics and Volcanology', 'webservices.ingv.it', 'it-earthquakes', 'Earthquakes located by INGV', 'https://terremoti.ingv.it/');
quakes('knmi-nl', 'Royal Netherlands Meteorological Institute', 'rdsa.knmi.nl', 'nl-earthquakes', 'Earthquakes located by KNMI', 'https://rdsa.knmi.nl/fdsnws/event/1');
quakes('gfz-de', 'GFZ Helmholtz Centre for Geosciences, GEOFON', 'geofon.gfz.de', 'geofon-earthquakes', 'Earthquakes located by GEOFON', 'https://geofon.gfz.de/');

publisher({ id: 'usgs-water', name: 'U.S. Geological Survey, National Water Information System', host: 'waterservices.usgs.gov', licence: 'US-PUBLIC-DOMAIN', caveat: 'Provisional and later revised. Not a warning service.' }, [
  {
    datasetId: 'us-streamflow-potomac', coinDomain: M, title: 'Potomac River flow near Washington, D.C.', refreshMs: HOUR,
    url: () => 'https://waterservices.usgs.gov/nwis/iv/?format=json&sites=01646500&parameterCd=00060',
    ...rows({ rows: 'value.timeSeries.*', time: 'values.0.value.0.dateTime', timeFormat: 'iso', missing: '-999999', subject: { idField: 'sourceInfo.siteCode.0.value', nameField: 'sourceInfo.siteName', prefix: 'usgs-water:' }, sourceUrl: 'https://waterdata.usgs.gov/monitoring-location/01646500/', measures: [{ field: 'values.0.value.0.value', indicator: 'water.streamflow', unit: 'ft3/s' }] }),
  },
]);

publisher({ id: 'noaa-awc', name: 'NOAA Aviation Weather Center', host: 'aviationweather.gov', licence: 'US-PUBLIC-DOMAIN', caveat: 'Airport reports as filed. Not for flight planning.' }, [
  {
    datasetId: 'riyadh-airport-weather', coinDomain: M, title: 'Riyadh airport temperature and pressure', refreshMs: HOUR,
    url: () => 'https://aviationweather.gov/api/data/metar?ids=OERK&format=json',
    ...rows({
      rows: '*', time: 'reportTime', timeFormat: 'iso', subject: { idField: 'icaoId', nameField: 'name', prefix: 'icao:' }, sourceUrl: 'https://aviationweather.gov/data/metar/?ids=OERK',
      measures: [
        { field: 'temp', indicator: 'weather.air_temperature', unit: '°C' },
        { field: 'altim', indicator: 'weather.air_pressure', unit: 'hPa' },
      ],
    }),
  },
]);

publisher({ id: 'nasa-jpl', name: 'NASA Jet Propulsion Laboratory, CNEOS', host: 'ssd-api.jpl.nasa.gov', licence: 'US-PUBLIC-DOMAIN', caveat: 'Reported by U.S. government sensors, sometimes weeks later. Not every event is listed.' }, [
  {
    datasetId: 'fireballs', coinDomain: M, title: 'Fireballs entering the atmosphere', refreshMs: DAY,
    url: () => 'https://ssd-api.jpl.nasa.gov/fireball.api?limit=200',
    ...rows({ rows: 'data.*', time: '0', timeFormat: 'utc', subject: place('earth', 'Earth'), sourceUrl: 'https://cneos.jpl.nasa.gov/fireballs/', measures: [{ field: '2', indicator: 'space.fireball_impact_energy', unit: 'kilotons of TNT' }] }),
  },
]);

publisher({ id: 'us-bts', name: 'U.S. Bureau of Transportation Statistics', host: 'data.bts.gov', licence: 'US-PUBLIC-DOMAIN', caveat: 'All travellers and vehicles counted together.' }, [
  {
    datasetId: 'us-border-crossings', coinDomain: M, title: 'U.S. border crossings, monthly', refreshMs: 7 * DAY,
    url: () => 'https://data.bts.gov/resource/keg4-3bc2.json?$select=date_trunc_ym(date) as p,sum(value) as v&$group=p&$order=p DESC&$limit=120',
    ...rows({ rows: '*', time: 'p', timeFormat: 'date', subject: place('USA', 'United States'), sourceUrl: 'https://data.bts.gov/d/keg4-3bc2', measures: [{ field: 'v', indicator: 'transport.border_crossings', unit: 'crossings per month' }] }),
  },
]);

publisher({ id: 'indec-ar', name: 'INDEC, via datos.gob.ar', host: 'apis.datos.gob.ar', licence: 'CC-BY-4.0', caveat: 'Index, December 2016 = 100.' }, [
  {
    datasetId: 'ar-consumer-prices', coinDomain: M, title: 'Argentina consumer price index', refreshMs: DAY,
    url: () => 'https://apis.datos.gob.ar/series/api/series/?ids=148.3_INIVELNAL_DICI_M_26&last=120&metadata=none',
    ...rows({ rows: 'data.*', time: '0', timeFormat: 'date', subject: place('ARG', 'Argentina'), sourceUrl: 'https://datos.gob.ar/series/api/series/?ids=148.3_INIVELNAL_DICI_M_26', measures: [{ field: '1', indicator: 'prices.consumer_index', unit: 'index' }] }),
  },
]);

publisher({ id: 'bcb-br', name: 'Central Bank of Brazil', host: 'api.bcb.gov.br', licence: 'ODBL-1.0', caveat: 'Share-alike applies to a derived database.' }, [
  {
    datasetId: 'br-inflation', coinDomain: M, title: 'Brazil monthly consumer price change', refreshMs: DAY,
    url: () => 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados/ultimos/20?formato=json',
    ...rows({ rows: '*', time: 'data', timeFormat: 'dmy', subject: place('BRA', 'Brazil'), sourceUrl: 'https://dadosabertos.bcb.gov.br/', measures: [{ field: 'valor', indicator: 'prices.consumer_change', unit: '% per month' }] }),
  },
]);

publisher({ id: 'nbu-ua', name: 'National Bank of Ukraine', host: 'bank.gov.ua', licence: 'UA-OPEN-DATA', caveat: 'Official rate, not a dealing price.' }, [
  {
    datasetId: 'ua-usd-rate', coinDomain: M, title: 'Ukrainian hryvnia per U.S. dollar', refreshMs: DAY,
    url: () => 'https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?valcode=USD&json',
    ...rows({ rows: '*', time: 'exchangedate', timeFormat: 'dmy', where: { cc: 'USD' }, subject: place('UKR', 'Ukraine'), sourceUrl: 'https://bank.gov.ua/en/markets/exchangerates', measures: [{ field: 'rate', indicator: 'fx.reference.usd_uah', unit: 'UAH per USD' }] }),
  },
]);

publisher({ id: 'ny-fed', name: 'Federal Reserve Bank of New York', host: 'markets.newyorkfed.org', licence: 'NEW-YORK-FED-TERMS', caveat: 'A reference rate, not an offer.',
  credit: 'The SOFR is subject to the Terms of Use posted at newyorkfed.org. The New York Fed is not responsible for publication of the SOFR by SunRey, does not sanction or endorse any particular republication, and has no liability for your use.' }, [
  {
    datasetId: 'us-sofr', coinDomain: M, title: 'U.S. secured overnight financing rate', refreshMs: DAY,
    url: () => 'https://markets.newyorkfed.org/api/rates/secured/sofr/last/90.json',
    ...rows({
      rows: 'refRates.*', time: 'effectiveDate', timeFormat: 'date', where: { type: 'SOFR' }, subject: place('USA', 'United States'), sourceUrl: 'https://www.newyorkfed.org/markets/reference-rates/sofr',
      measures: [
        { field: 'percentRate', indicator: 'rates.sofr', unit: '%' },
        { field: 'volumeInBillions', indicator: 'rates.sofr.volume', unit: 'billion US$' },
      ],
    }),
  },
]);

publisher({ id: 'riksbank-se', name: 'Sveriges Riksbank', host: 'api.riksbank.se', licence: 'RIKSBANK-OPEN-DATA', caveat: 'Official rate, not a dealing price.', credit: 'Source: Sveriges Riksbank' }, [
  {
    datasetId: 'se-usd-rate', coinDomain: M, title: 'Swedish kronor per U.S. dollar', refreshMs: DAY,
    url: () => 'https://api.riksbank.se/swea/v1/Observations/Latest/SEKUSDPMI',
    ...rows({ rows: '', time: 'date', timeFormat: 'date', subject: place('SWE', 'Sweden'), sourceUrl: 'https://www.riksbank.se/en-gb/statistics/interest-rates-and-exchange-rates/', measures: [{ field: 'value', indicator: 'fx.reference.usd_sek', unit: 'SEK per USD' }] }),
  },
]);

publisher({ id: 'gbif', name: 'Global Biodiversity Information Facility', host: 'api.gbif.org', licence: 'OWN-MEASUREMENT', caveat: 'A count of records, not of animals or plants.' }, [
  {
    datasetId: 'species-records', coinDomain: M, title: 'Species occurrence records worldwide', refreshMs: DAY,
    url: () => 'https://api.gbif.org/v1/occurrence/count',
    parse: (body, nowMs) => parseCount(body, nowMs, { path: '', indicator: 'biodiversity.occurrence_records', unit: 'records', subject: place('WLD', 'World'), sourceUrl: 'https://www.gbif.org/' }),
  },
]);

// ── SunRey Coin: people, work, health and knowledge ──────────────────────────

const S: CoinDomain = 'SUNREY_COIN';

publisher({ id: 'eurostat', name: 'Eurostat', host: 'ec.europa.eu', licence: 'CC-BY-4.0', caveat: 'Seasonally adjusted and revised.' }, [
  {
    datasetId: 'eu-unemployment', coinDomain: S, title: 'Unemployment rate, European countries, monthly', refreshMs: DAY,
    url: () => 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/une_rt_m?s_adj=SA&age=TOTAL&unit=PC_ACT&sex=T&lastTimePeriod=36',
    parse: (body) => parseJsonStat(body, { time: 'time', timeFormat: 'month', geo: 'geo', geoPrefix: 'eurostat:', indicator: 'labour.unemployment_rate', unit: '% of labour force', sourceUrl: 'https://ec.europa.eu/eurostat/databrowser/view/une_rt_m/' }),
  },
]);

publisher({ id: 'ssb-no', name: 'Statistics Norway', host: 'data.ssb.no', licence: 'CC-BY-4.0', caveat: 'Population on 1 January.' }, [
  {
    datasetId: 'no-population', coinDomain: S, title: 'Norway population', refreshMs: 7 * DAY,
    url: () => 'https://data.ssb.no/api/pxwebapi/v2/tables/07459/data?lang=en&outputFormat=json-stat2&valueCodes[ContentsCode]=Personer1&valueCodes[Tid]=top(40)&valueCodes[Region]=0',
    parse: (body) => parseJsonStat(body, { time: 'Tid', timeFormat: 'year-start', geo: 'Region', geoPrefix: 'ssb:', indicator: 'population.total', unit: 'people', sourceUrl: 'https://www.ssb.no/en/statbank/table/07459' }),
  },
]);

publisher({ id: 'cbs-nl', name: 'Statistics Netherlands', host: 'opendata.cbs.nl', licence: 'CC-BY-4.0', caveat: 'Population on 1 January.' }, [
  {
    datasetId: 'nl-population', coinDomain: S, title: 'Netherlands population', refreshMs: 7 * DAY,
    url: () => 'https://opendata.cbs.nl/ODataApi/odata/37296ned/TypedDataSet?$select=ID,Perioden,TotaleBevolking_1',
    ...rows({ rows: 'value.*', time: 'Perioden', timeFormat: 'year-start', subject: place('NLD', 'Netherlands'), sourceUrl: 'https://opendata.cbs.nl/statline/#/CBS/nl/dataset/37296ned/', measures: [{ field: 'TotaleBevolking_1', indicator: 'population.total', unit: 'people' }] }),
  },
]);

publisher({ id: 'statcan', name: 'Statistics Canada', host: 'www150.statcan.gc.ca', licence: 'STATCAN-OPEN', caveat: 'Quarterly estimates, later revised.' }, [
  {
    datasetId: 'ca-population', coinDomain: S, title: 'Canada population, quarterly', refreshMs: 7 * DAY,
    url: (nowMs) => `https://www150.statcan.gc.ca/t1/wds/rest/getDataFromVectorByReferencePeriodRange?vectorIds=%221%22&startRefPeriod=2000-01-01&endReferencePeriod=${day(nowMs)}`,
    ...rows({ rows: '*.object.vectorDataPoint.*', time: 'refPer', timeFormat: 'date', subject: place('CAN', 'Canada'), sourceUrl: 'https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1710000901', measures: [{ field: 'value', indicator: 'population.total', unit: 'people' }] }),
  },
]);

publisher({ id: 'dosm-my', name: 'Department of Statistics Malaysia, via data.gov.my', host: 'api.data.gov.my', licence: 'CC-BY-4.0', caveat: 'Mid-year estimates.' }, [
  {
    datasetId: 'my-population', coinDomain: S, title: 'Malaysia population', refreshMs: 7 * DAY,
    // The trailing slash matters: without it the API redirects.
    url: () => 'https://api.data.gov.my/data-catalogue/?id=population_malaysia&limit=2000&sort=-date',
    ...rows({ rows: '*', time: 'date', timeFormat: 'date', where: { age: 'overall', sex: 'both', ethnicity: 'overall' }, subject: place('MYS', 'Malaysia'), sourceUrl: 'https://data.gov.my/data-catalogue/population_malaysia', measures: [{ field: 'population', indicator: 'population.total', unit: 'thousand people' }] }),
  },
]);

publisher({ id: 'estat-jp', name: 'Statistics Bureau of Japan, Statistics Dashboard', host: 'dashboard.e-stat.go.jp', licence: 'ESTAT-DASHBOARD-TERMS', caveat: 'Counted on 1 October, dated here to the end of that year.',
  credit: 'This service uses the API feature of Statistics Dashboard, but the contents of this service are not guaranteed by the Statistics Bureau of Japan.' }, [
  {
    datasetId: 'jp-population', coinDomain: S, title: 'Japan population', refreshMs: 7 * DAY,
    url: (nowMs) => `https://dashboard.e-stat.go.jp/api/1.0/Json/getData?Lang=EN&IndicatorCode=0201010000000010000&RegionCode=00000&Time=${new Date(nowMs).getUTCFullYear() - 2}CY00`,
    ...rows({ rows: 'GET_STATS.STATISTICAL_DATA.DATA_INF.DATA_OBJ.*', time: 'VALUE.@time', timeFormat: 'year', subject: place('JPN', 'Japan'), sourceUrl: 'https://dashboard.e-stat.go.jp/en/', measures: [{ field: 'VALUE.$', indicator: 'population.total', unit: 'people' }] }),
  },
]);

publisher({ id: 'us-bls', name: 'U.S. Bureau of Labor Statistics', host: 'api.bls.gov', licence: 'US-PUBLIC-DOMAIN', caveat: 'Seasonally adjusted and revised.' }, [
  {
    datasetId: 'us-unemployment', coinDomain: S, title: 'U.S. unemployment rate', refreshMs: DAY,
    url: () => 'https://api.bls.gov/publicAPI/v1/timeseries/data/LNS14000000',
    ...rows({ rows: 'Results.series.*.data.*', time: 'year+period', timeFormat: 'month', subject: place('USA', 'United States'), sourceUrl: 'https://www.bls.gov/cps/', measures: [{ field: 'value', indicator: 'labour.unemployment_rate', unit: '% of labour force' }] }),
  },
]);

publisher({ id: 'us-cdc', name: 'U.S. Centers for Disease Control and Prevention', host: 'data.cdc.gov', licence: 'US-PUBLIC-DOMAIN', caveat: 'Recent weeks are incomplete and rise as certificates arrive.' }, [
  {
    datasetId: 'us-weekly-deaths', coinDomain: S, title: 'U.S. deaths from all causes, weekly', refreshMs: DAY,
    url: () => "https://data.cdc.gov/resource/r8kw-7aab.json?$select=end_date,total_deaths&$where=`group`='By Week' AND state='United States'&$order=end_date DESC&$limit=400",
    ...rows({ rows: '*', time: 'end_date', timeFormat: 'date', subject: place('USA', 'United States'), sourceUrl: 'https://data.cdc.gov/d/r8kw-7aab', measures: [{ field: 'total_deaths', indicator: 'health.deaths_all_causes', unit: 'deaths per week' }] }),
  },
]);

publisher({ id: 'ukhsa', name: 'UK Health Security Agency', host: 'api.ukhsa-dashboard.data.gov.uk', licence: 'OGL-UK-3.0', caveat: 'Provisional surveillance figures.' }, [
  {
    datasetId: 'england-flu-icu', coinDomain: S, title: 'England flu intensive-care admission rate, weekly', refreshMs: DAY,
    url: (nowMs) => `https://api.ukhsa-dashboard.data.gov.uk/themes/infectious_disease/sub_themes/respiratory/topics/Influenza/geography_types/Nation/geographies/England/metrics/influenza_healthcare_ICUHDUadmissionRateByWeek?page_size=365&year=${new Date(nowMs).getUTCFullYear()}`,
    ...rows({ rows: 'results.*', time: 'date', timeFormat: 'date', where: { stratum: 'default', sex: 'all', age: 'all' }, subject: place('gbr:E92000001', 'England'), sourceUrl: 'https://ukhsa-dashboard.data.gov.uk/', measures: [{ field: 'metric_value', indicator: 'health.flu_icu_admission_rate', unit: 'per 100,000 people' }] }),
  },
]);

publisher({ id: 'unhcr', name: 'UNHCR Refugee Population Statistics', host: 'api.unhcr.org', licence: 'CC-BY-4.0', caveat: 'End-of-year figures, partly estimated.' }, [
  {
    datasetId: 'world-displacement', coinDomain: S, title: 'Refugees and displaced people worldwide', refreshMs: 7 * DAY,
    // The current year holds a mid-year figure, so it waits until the year is complete.
    url: (nowMs) => `https://api.unhcr.org/population/v1/population/?limit=100&yearFrom=2000&yearTo=${new Date(nowMs).getUTCFullYear() - 1}`,
    ...rows({
      rows: 'items.*', time: 'year', timeFormat: 'year', subject: place('WLD', 'World'), sourceUrl: 'https://www.unhcr.org/refugee-statistics/',
      measures: [
        { field: 'refugees', indicator: 'displacement.refugees', unit: 'people' },
        { field: 'asylum_seekers', indicator: 'displacement.asylum_seekers', unit: 'people' },
        { field: 'idps', indicator: 'displacement.internally_displaced', unit: 'people' },
        { field: 'stateless', indicator: 'displacement.stateless', unit: 'people' },
      ],
    }),
  },
]);

publisher({ id: 'wikimedia', name: 'Wikimedia Foundation', host: 'wikimedia.org', licence: 'CC0-1.0', caveat: 'Page views, not people.' }, [
  {
    datasetId: 'wikimedia-pageviews', coinDomain: S, title: 'Wikimedia page views worldwide, monthly', refreshMs: DAY,
    url: (nowMs) => `https://wikimedia.org/api/rest_v1/metrics/pageviews/aggregate/all-projects/all-access/user/monthly/2020010100/${day(nowMs).slice(0, 7).replace('-', '')}0100`,
    ...rows({ rows: 'items.*', time: 'timestamp', timeFormat: 'ymdh', subject: place('WLD', 'World'), sourceUrl: 'https://stats.wikimedia.org/', measures: [{ field: 'views', indicator: 'knowledge.wikimedia_pageviews', unit: 'views per month' }] }),
  },
]);

function counter(id: string, name: string, host: string, licence: keyof typeof LICENCES, title: string, unit: string, path: string, url: (year: number) => string, sourceUrl: string): void {
  publisher({ id, name, host, licence, caveat: 'A running total for the calendar year, read once a day.' }, [
    {
      datasetId: `${id}-year-total`, coinDomain: S, title, refreshMs: DAY,
      url: (nowMs) => url(new Date(nowMs).getUTCFullYear()),
      parse: (body, nowMs) => parseCount(body, nowMs, { path, indicator: `knowledge.${id}.year_total`, unit, subject: place('WLD', 'World'), sourceUrl }),
    },
  ]);
}
counter('pubmed', 'U.S. National Library of Medicine, PubMed', 'eutils.ncbi.nlm.nih.gov', 'US-PUBLIC-DOMAIN', 'Medical papers indexed this year', 'papers', 'esearchresult.count',
  (year) => `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${year}%5Bpdat%5D&rettype=count&retmode=json`, 'https://pubmed.ncbi.nlm.nih.gov/');
counter('crossref', 'Crossref', 'api.crossref.org', 'CC0-1.0', 'Research works published this year', 'works', 'message.total-results',
  (year) => `https://api.crossref.org/works?rows=0&filter=from-pub-date:${year},until-pub-date:${year}`, 'https://www.crossref.org/');
counter('datacite', 'DataCite', 'api.datacite.org', 'CC0-1.0', 'Research datasets and outputs registered for this year', 'records', 'meta.total',
  (year) => `https://api.datacite.org/dois?page[size]=0&query=publicationYear:${year}`, 'https://datacite.org/');
counter('openalex', 'OpenAlex', 'api.openalex.org', 'CC0-1.0', 'Research works catalogued for this year', 'works', 'meta.count',
  (year) => `https://api.openalex.org/works?filter=publication_year:${year}&per-page=1&select=id`, 'https://openalex.org/');
counter('hal-fr', 'HAL, French open archive', 'api.archives-ouvertes.fr', 'OWN-MEASUREMENT', 'Research records dated this year in HAL', 'records', 'response.numFound',
  (year) => `https://api.archives-ouvertes.fr/search/?q=producedDateY_i:${year}&rows=0`, 'https://hal.science/');
publisher({ id: 'internet-archive', name: 'Internet Archive', host: 'archive.org', licence: 'OWN-MEASUREMENT', caveat: 'A count of items, not of distinct works.' }, [
  {
    datasetId: 'internet-archive-texts', coinDomain: S, title: 'Texts held by the Internet Archive', refreshMs: DAY,
    url: () => 'https://archive.org/advancedsearch.php?q=mediatype:texts&rows=0&output=json',
    parse: (body, nowMs) => parseCount(body, nowMs, { path: 'response.numFound', indicator: 'knowledge.internet_archive.texts', unit: 'items', subject: place('WLD', 'World'), sourceUrl: 'https://archive.org/details/texts' }),
  },
]);
counter('clinicaltrials', 'U.S. National Library of Medicine, ClinicalTrials.gov', 'clinicaltrials.gov', 'US-PUBLIC-DOMAIN', 'Clinical studies first posted this year', 'studies', 'totalCount',
  (year) => `https://clinicaltrials.gov/api/v2/studies?countTotal=true&pageSize=1&fields=NCTId&query.term=AREA%5BStudyFirstPostDate%5DRANGE%5B${year}-01-01,MAX%5D`, 'https://clinicaltrials.gov/');

publisher({ id: 'openfda', name: 'U.S. Food and Drug Administration, openFDA', host: 'api.fda.gov', licence: 'CC0-1.0', caveat: 'Unvalidated. Not for medical decisions.' }, [
  {
    datasetId: 'us-drug-shortages', coinDomain: S, title: 'U.S. drug shortages by status', refreshMs: DAY,
    url: () => 'https://api.fda.gov/drug/shortages.json?count=status',
    parse: (body, nowMs) =>
      select(body, 'results.*').flatMap((row) => {
        const status = cleanText(select(row, 'term')[0]);
        return status === null ? [] : parseCount(row, nowMs, { path: 'count', indicator: `health.drug_shortages.${status.toLowerCase().replace(/[^a-z]+/g, '_')}`, unit: 'products', subject: place('USA', 'United States'), sourceUrl: 'https://open.fda.gov/apis/drug/drugshortages/' });
      }),
  },
]);

// ── SkyRey Coin: what governments do and publish ─────────────────────────────

const K: CoinDomain = 'SKYREY_COIN';

/** Monthly totals from a city or state portal. The current month is left out until it is complete. */
function monthly(
  source: { id: string; name: string; host: string; licence: keyof typeof LICENCES },
  table: { id: string; column: string; title: string; indicator: string; unit: string },
): void {
  publisher({ ...source, caveat: 'Monthly totals only. Individual records are never requested.' }, [
    {
      datasetId: `${source.id}-${table.id}`, coinDomain: K, title: `${source.name}: ${table.title}, monthly`, refreshMs: DAY,
      url: (nowMs) => {
        const now = new Date(nowMs);
        const until = day(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
        const from = day(Date.UTC(now.getUTCFullYear() - 3, now.getUTCMonth(), 1));
        return `https://${source.host}/resource/${table.id}.json?$select=date_trunc_ym(${table.column}) as p,count(*) as n&$group=p&$order=p DESC&$limit=36&$where=${table.column} >= '${from}' AND ${table.column} < '${until}'`;
      },
      ...rows({
        rows: '*', time: 'p', timeFormat: 'date', subject: place(`government:${source.id}`, source.name), sourceUrl: `https://${source.host}/d/${table.id}`,
        measures: [{ field: 'n', indicator: table.indicator, unit: table.unit }],
      }),
    },
  ]);
}
const PERMITS = { title: 'building permits', indicator: 'civic.building_permits', unit: 'permits per month' };

monthly({ id: 'san-francisco', name: 'City and County of San Francisco', host: 'data.sf.gov', licence: 'PDDL-1.0' }, { id: 'i98e-djp9', column: 'filed_date', ...PERMITS });
monthly({ id: 'seattle', name: 'City of Seattle', host: 'data.seattle.gov', licence: 'PUBLIC-DOMAIN' }, { id: '76t5-zqzr', column: 'issueddate', ...PERMITS });
monthly({ id: 'austin', name: 'City of Austin', host: 'data.austintexas.gov', licence: 'PUBLIC-DOMAIN' }, { id: '3syk-w9eu', column: 'issue_date', ...PERMITS });
monthly({ id: 'colorado', name: 'State of Colorado', host: 'data.colorado.gov', licence: 'PUBLIC-DOMAIN' },
  { id: '4ykn-tg5h', column: 'entityformdate', title: 'business registrations', indicator: 'civic.business_registrations', unit: 'registrations per month' });
monthly({ id: 'calgary', name: 'City of Calgary', host: 'data.calgary.ca', licence: 'OGL-CALGARY' }, { id: 'c2es-76ed', column: 'issueddate', ...PERMITS });
monthly({ id: 'edmonton', name: 'City of Edmonton', host: 'data.edmonton.ca', licence: 'EDMONTON-OPEN-DATA-2.1' }, { id: '24uj-dj8v', column: 'issue_date', ...PERMITS });
monthly({ id: 'winnipeg', name: 'City of Winnipeg', host: 'data.winnipeg.ca', licence: 'OGL-WINNIPEG' },
  { id: 'u7f6-5326', column: 'open_date', title: 'service requests', indicator: 'civic.service_requests', unit: 'requests per month' });

/** How many datasets a government publishes openly: a plain measure of transparency, not a score. */
function portal(id: string, name: string, base: string): void {
  publisher({ id: `portal-${id}`, name, host: new URL(base).hostname, licence: 'OWN-MEASUREMENT', caveat: 'A count of datasets. It says nothing about their quality or use.' }, [
    {
      datasetId: `portal-${id}-datasets`, coinDomain: K, title: `${name}: open datasets published`, refreshMs: DAY,
      url: () => `${base}/api/3/action/package_search?rows=0`,
      parse: (body, nowMs) => parseCount(body, nowMs, { path: 'result.count', indicator: 'transparency.open_datasets', unit: 'datasets', subject: place(`portal:${id}`, name), sourceUrl: base }),
    },
  ]);
}
for (const [id, name, base] of [
  ['canada', 'Government of Canada', 'https://open.canada.ca/data'],
  ['united-kingdom', 'UK Government', 'https://ckan.publishing.service.gov.uk'],
  ['ireland', 'Government of Ireland', 'https://data.gov.ie'],
  ['germany', 'GovData, Germany', 'https://ckan.govdata.de'],
  ['switzerland', 'Swiss Confederation', 'https://ckan.opendata.swiss'],
  ['new-zealand', 'New Zealand Government', 'https://catalogue.data.govt.nz'],
  ['latvia', 'Government of Latvia', 'https://data.gov.lv/dati'],
  ['ukraine', 'Government of Ukraine', 'https://data.gov.ua'],
  ['israel', 'Government of Israel', 'https://data.gov.il'],
  ['thailand', 'Government of Thailand', 'https://data.go.th'],
  ['british-columbia', 'Province of British Columbia', 'https://catalogue.data.gov.bc.ca'],
  ['alberta', 'Province of Alberta', 'https://open.alberta.ca'],
  ['quebec', 'Données Québec', 'https://www.donneesquebec.ca/recherche'],
  ['toronto', 'City of Toronto', 'https://ckan0.cf.opendata.inter.prod-toronto.ca'],
  ['new-south-wales', 'New South Wales Government', 'https://data.nsw.gov.au/data'],
  ['queensland', 'Queensland Government', 'https://www.data.qld.gov.au'],
  ['victoria', 'Victorian Government', 'https://discover.data.vic.gov.au'],
  ['south-australia', 'Government of South Australia', 'https://data.sa.gov.au/data'],
  ['western-australia', 'Government of Western Australia', 'https://catalogue.data.wa.gov.au'],
  ['boston', 'City of Boston', 'https://data.boston.gov'],
  ['northern-ireland', 'Northern Ireland public sector', 'https://admin.opendatani.gov.uk'],
  ['nhsbsa', 'NHS Business Services Authority', 'https://opendata.nhsbsa.net'],
  ['nhs-scotland', 'Public Health Scotland', 'https://www.opendata.nhs.scot'],
  ['netherlands', 'Government of the Netherlands', 'https://data.overheid.nl/data'],
  ['uruguay', 'Government of Uruguay', 'https://catalogodatos.gub.uy'],
  ['chile', 'Government of Chile', 'https://datos.gob.cl'],
  ['virginia', 'Commonwealth of Virginia', 'https://data.virginia.gov'],
  ['california', 'State of California', 'https://data.ca.gov'],
  ['hawaii', 'State of Hawaii', 'https://opendata.hawaii.gov'],
  ['berlin', 'State of Berlin', 'https://datenregister.berlin.de'],
  ['tuscany', 'Region of Tuscany', 'https://dati.toscana.it'],
  ['trentino', 'Autonomous Province of Trento', 'https://dati.trentino.it'],
  ['western-pennsylvania', 'Western Pennsylvania Regional Data Center', 'https://data.wprdc.org'],
  ['phoenix', 'City of Phoenix', 'https://www.phoenixopendata.com'],
  ['milwaukee', 'City of Milwaukee', 'https://data.milwaukee.gov'],
  ['houston', 'City of Houston', 'https://data.houstontx.gov'],
  ['san-antonio', 'City of San Antonio', 'https://data.sanantonio.gov'],
  ['zurich', 'City of Zurich', 'https://data.stadt-zuerich.ch'],
  ['barcelona', 'City of Barcelona', 'https://opendata-ajuntament.barcelona.cat/data'],
  ['humanitarian-data-exchange', 'UN OCHA, Humanitarian Data Exchange', 'https://data.humdata.org'],
] as const) {
  portal(id, name, base);
}

publisher({ id: 'us-fema', name: 'U.S. Federal Emergency Management Agency, OpenFEMA', host: 'www.fema.gov', licence: 'US-PUBLIC-DOMAIN', caveat: 'Not endorsed by FEMA. Declarations, not damage.' }, [
  {
    datasetId: 'us-disaster-declarations', coinDomain: K, title: 'U.S. disaster declarations', refreshMs: DAY,
    url: () => 'https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries?$top=1000&$orderby=declarationDate%20desc&$select=femaDeclarationString,state,declarationDate,incidentType',
    parse: (body) => {
      // One declaration repeats for every county it covers.
      const seen = new Set<string>();
      return select(body, 'DisasterDeclarationsSummaries.*').flatMap((row) => {
        const field = (name: string): string | null => cleanText(select(row, name)[0]);
        const id = field('femaDeclarationString');
        const state = field('state');
        const declared = field('declarationDate');
        if (id === null || state === null || declared === null || Number.isNaN(Date.parse(declared)) || seen.has(id)) return [];
        seen.add(id);
        return [{ recordId: id, subject: { id: `usa-state:${state}`, name: state }, indicator: 'public_record.disaster_declaration', observedAt: new Date(declared).toISOString(), value: null, unit: null, text: field('incidentType'), sourceUrl: 'https://www.fema.gov/disaster/declarations' }];
      });
    },
  },
]);

export const PUBLISHER_SOURCES: readonly Source[] = Object.freeze(sources);
export const PUBLISHER_DATASETS: readonly Dataset[] = Object.freeze(datasets);

/** Answered live on 29 December 2026; not collected until someone confirms commercial reuse is allowed. */
export const AWAITING_RIGHTS: readonly { readonly coinDomain: CoinDomain; readonly publisher: string; readonly host: string }[] = Object.freeze([
  { coinDomain: M, publisher: 'IMGW, Polish weather service', host: 'danepubliczne.imgw.pl' },
  { coinDomain: M, publisher: 'Norges Bank', host: 'data.norges-bank.no' },
  { coinDomain: M, publisher: 'National Bank of Poland', host: 'api.nbp.pl' },
  { coinDomain: M, publisher: 'Croatian National Bank', host: 'api.hnb.hr' },
  { coinDomain: M, publisher: 'Bank of Israel', host: 'boi.org.il' },
  { coinDomain: M, publisher: 'National Bank of Georgia', host: 'nbg.gov.ge' },
  { coinDomain: M, publisher: 'Red Eléctrica de España', host: 'apidatos.ree.es' },
  { coinDomain: M, publisher: 'Elering, Estonian grid operator', host: 'dashboard.elering.ee' },
  { coinDomain: M, publisher: 'EMSC, European-Mediterranean Seismological Centre', host: 'www.seismicportal.eu' },
  { coinDomain: M, publisher: 'Israel Central Bureau of Statistics', host: 'api.cbs.gov.il' },
  { coinDomain: M, publisher: 'Czech National Bank', host: 'api.cnb.cz' },
  { coinDomain: M, publisher: 'Hong Kong Observatory', host: 'data.weather.gov.hk' },
  { coinDomain: M, publisher: 'Swiss Seismological Service', host: 'eida.ethz.ch' },
  { coinDomain: M, publisher: 'Metropolitan Transportation Authority, New York', host: 'data.ny.gov' },
  { coinDomain: S, publisher: 'IBGE, Brazil', host: 'servicodados.ibge.gov.br' },
  { coinDomain: S, publisher: 'Singapore Department of Statistics', host: 'tablebuilder.singstat.gov.sg' },
  { coinDomain: S, publisher: 'UN Statistics Division, SDG indicators', host: 'unstats.un.org' },
  { coinDomain: S, publisher: 'UNESCO Institute for Statistics (share-alike)', host: 'api.uis.unesco.org' },
  { coinDomain: S, publisher: 'The DHS Program', host: 'api.dhsprogram.com' },
  { coinDomain: K, publisher: 'City of Chicago (contracts)', host: 'data.cityofchicago.org' },
  { coinDomain: K, publisher: 'City of New Orleans', host: 'data.nola.gov' },
  { coinDomain: K, publisher: 'City of Baton Rouge', host: 'data.brla.gov' },
  { coinDomain: K, publisher: 'City of Cambridge, Massachusetts', host: 'data.cambridgema.gov' },
  { coinDomain: K, publisher: 'City of Los Angeles', host: 'data.lacity.org' },
  { coinDomain: K, publisher: 'City of Kansas City', host: 'data.kcmo.org' },
  { coinDomain: K, publisher: 'City of Cincinnati', host: 'data.cincinnati-oh.gov' },
  { coinDomain: K, publisher: 'Government of Catalonia', host: 'analisi.transparenciacatalunya.cat' },
  { coinDomain: K, publisher: 'City of Dallas', host: 'www.dallasopendata.com' },
]);
