/**
 * The open-data catalog. Every source is free, needs no key, and publishes
 * terms that permit commercial reuse with attribution. Sources whose terms
 * exclude commercial use (for example WHO's Global Health Observatory and
 * Open-Meteo's free tier) are deliberately absent.
 *
 * The rights notes are an engineering reading of published terms, not legal
 * advice; counsel should confirm them before a commercial data product.
 */

import {
  parseCarbonIntensity,
  parseContractsFinder,
  parseElexonGeneration,
  parseEonetEvents,
  parseFederalRegister,
  parseTreasuryDebt,
  parseUsaSpendingAgencies,
  parseUsgsEarthquakes,
  parseWorldBank,
} from './parsers.ts';
import { PUBLISHER_DATASETS, PUBLISHER_SOURCES } from './publishers.ts';
import type { CoinDomain, Dataset, Source } from './types.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const YEARS_OF_HISTORY = 30;

export const SOURCES: readonly Source[] = Object.freeze([
  {
    id: 'world-bank-wdi',
    publisher: 'World Bank, World Development Indicators',
    host: 'api.worldbank.org',
    licenseId: 'CC-BY-4.0',
    licenseUrl: 'https://datacatalog.worldbank.org/public-licenses',
    attribution: 'World Bank, World Development Indicators (CC BY 4.0)',
    caveat: 'Annual figures, often published one to three years late and later revised.',
  },
  {
    id: 'world-bank-wgi',
    publisher: 'World Bank, Worldwide Governance Indicators',
    host: 'api.worldbank.org',
    licenseId: 'CC-BY-4.0',
    licenseUrl: 'https://www.worldbank.org/en/publication/worldwide-governance-indicators',
    attribution: 'World Bank, Worldwide Governance Indicators (CC BY 4.0)',
    caveat:
      'Perception-based research estimates. Read each with its standard error; the six dimensions are not combined into a score.',
  },
  {
    id: 'usgs-earthquakes',
    publisher: 'U.S. Geological Survey',
    host: 'earthquake.usgs.gov',
    licenseId: 'US-PUBLIC-DOMAIN',
    licenseUrl: 'https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits',
    attribution: 'Earthquake data courtesy of the U.S. Geological Survey',
    caveat: 'Early magnitudes are revised. Not an emergency warning service.',
  },
  {
    id: 'nasa-eonet',
    publisher: 'NASA Earth Observatory, EONET',
    host: 'eonet.gsfc.nasa.gov',
    licenseId: 'US-PUBLIC-DOMAIN',
    licenseUrl: 'https://eonet.gsfc.nasa.gov/what-is-eonet',
    attribution: 'Natural event data from NASA EONET',
    caveat: 'Curated events, not a complete record. Not an emergency warning service.',
  },
  {
    id: 'gb-carbon-intensity',
    publisher: 'National Energy System Operator, Carbon Intensity API',
    host: 'api.carbonintensity.org.uk',
    licenseId: 'CC-BY-4.0',
    licenseUrl: 'https://carbonintensity.org.uk/',
    attribution: 'Carbon Intensity API, NESO (CC BY 4.0)',
    caveat: 'Estimated for Great Britain only.',
  },
  {
    id: 'elexon-bmrs',
    publisher: 'Elexon, Insights Solution',
    host: 'data.elexon.co.uk',
    licenseId: 'ELEXON-BMRS-LICENCE',
    licenseUrl: 'https://www.elexon.co.uk/disclaimer-and-reservation-of-rights/',
    attribution: 'Contains BMRS data © Elexon Limited copyright and database right 2026',
    caveat: 'Operational metering, revised after settlement. Negative values are exports or pumping.',
  },
  {
    id: 'us-treasury-fiscaldata',
    publisher: 'U.S. Department of the Treasury, Fiscal Data',
    host: 'api.fiscaldata.treasury.gov',
    licenseId: 'US-PUBLIC-DOMAIN',
    licenseUrl: 'https://fiscaldata.treasury.gov/about-us/',
    attribution: 'U.S. Department of the Treasury, Fiscal Data',
    caveat: 'Business days only.',
  },
  {
    id: 'usaspending',
    publisher: 'USAspending.gov',
    host: 'api.usaspending.gov',
    licenseId: 'US-PUBLIC-DOMAIN',
    licenseUrl: 'https://www.usaspending.gov/about',
    attribution: 'USAspending.gov',
    caveat: 'Agency totals for the fiscal year to date. Spending does not measure outcome.',
  },
  {
    id: 'federal-register',
    publisher: 'Federal Register',
    host: 'www.federalregister.gov',
    licenseId: 'US-PUBLIC-DOMAIN',
    licenseUrl: 'https://www.federalregister.gov/reader-aids/policy/legal-status',
    attribution: 'Federal Register',
    caveat: 'Titles and dates of notices. Not the official legal edition.',
  },
  {
    id: 'uk-contracts-finder',
    publisher: 'UK Cabinet Office, Contracts Finder',
    host: 'www.contractsfinder.service.gov.uk',
    licenseId: 'OGL-UK-3.0',
    licenseUrl: 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
    attribution: 'Contains public sector information licensed under the Open Government Licence v3.0',
    caveat: 'Awards as entered by buyers. Supplier and contact details are not collected.',
  },
  ...PUBLISHER_SOURCES,
]);

function worldBank(
  coinDomain: CoinDomain,
  sourceId: 'world-bank-wdi' | 'world-bank-wgi',
  indicators: readonly (readonly [code: string, title: string, unit: string])[],
): readonly Dataset[] {
  const databaseId = sourceId === 'world-bank-wgi' ? 3 : 2;
  return indicators.map(([code, title, unit]) => ({
    sourceId,
    datasetId: code,
    coinDomain,
    title,
    refreshMs: 7 * DAY,
    url: () =>
      `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&source=${databaseId}&per_page=20000&mrv=${YEARS_OF_HISTORY}`,
    parse: (body) => parseWorldBank(body, code, unit),
  }));
}

/** SunRey Coin: people, and how they live, learn, work and connect. */
const HUMAN = worldBank('SUNREY_COIN', 'world-bank-wdi', [
  ['SP.POP.TOTL', 'Population', 'people'],
  ['SP.URB.TOTL.IN.ZS', 'Urban population', '% of population'],
  ['SP.DYN.LE00.IN', 'Life expectancy at birth', 'years'],
  ['SP.DYN.IMRT.IN', 'Infant mortality', 'per 1,000 live births'],
  ['SH.XPD.CHEX.PC.CD', 'Health expenditure per person', 'current US$'],
  ['SH.MED.PHYS.ZS', 'Physicians', 'per 1,000 people'],
  ['SE.PRM.ENRR', 'Primary school enrolment', '% gross'],
  ['SE.SEC.ENRR', 'Secondary school enrolment', '% gross'],
  ['SE.TER.ENRR', 'Tertiary enrolment', '% gross'],
  ['SE.ADT.LITR.ZS', 'Adult literacy', '% of adults'],
  ['SL.TLF.TOTL.IN', 'Labour force', 'people'],
  ['SL.UEM.TOTL.ZS', 'Unemployment', '% of labour force'],
  ['SL.UEM.1524.ZS', 'Youth unemployment', '% of labour force aged 15-24'],
  ['SL.TLF.CACT.FE.ZS', 'Female labour participation', '% of women aged 15+'],
  ['NY.GDP.PCAP.PP.KD', 'GDP per person, PPP', 'constant international $'],
  ['NE.CON.PRVT.PC.KD', 'Household consumption per person', 'constant US$'],
  ['FP.CPI.TOTL.ZG', 'Consumer price inflation', '% per year'],
  ['SI.POV.GINI', 'Gini index', 'index 0-100'],
  ['BX.TRF.PWKR.CD.DT', 'Remittances received', 'current US$'],
  ['FX.OWN.TOTL.ZS', 'Account ownership', '% of adults'],
  ['IT.NET.USER.ZS', 'Internet users', '% of population'],
  ['IT.CEL.SETS.P2', 'Mobile subscriptions', 'per 100 people'],
  ['EG.ELC.ACCS.ZS', 'Access to electricity', '% of population'],
  ['SH.H2O.BASW.ZS', 'Basic drinking water', '% of population'],
]);

/** MoonRey Coin: production, energy, resources, logistics and the physical world. */
const PRODUCTIVE: readonly Dataset[] = [
  ...worldBank('MOONREY_COIN', 'world-bank-wdi', [
    ['NV.IND.MANF.KD', 'Manufacturing value added', 'constant US$'],
    ['NV.IND.TOTL.KD', 'Industry value added', 'constant US$'],
    ['NV.AGR.TOTL.KD', 'Agriculture value added', 'constant US$'],
    ['NV.SRV.TOTL.KD', 'Services value added', 'constant US$'],
    ['NE.GDI.FTOT.KD', 'Gross fixed capital formation', 'constant US$'],
    ['TX.VAL.TECH.CD', 'High-technology exports', 'current US$'],
    ['NE.EXP.GNFS.KD', 'Exports of goods and services', 'constant US$'],
    ['EG.USE.PCAP.KG.OE', 'Energy use per person', 'kg of oil equivalent'],
    ['EG.USE.ELEC.KH.PC', 'Electricity use per person', 'kWh'],
    ['EG.ELC.RNEW.ZS', 'Renewable electricity output', '% of electricity output'],
    ['EG.FEC.RNEW.ZS', 'Renewable energy consumption', '% of final energy use'],
    ['EG.ELC.LOSS.ZS', 'Electricity transmission losses', '% of output'],
    ['IS.SHP.GOOD.TU', 'Container port traffic', 'TEU'],
    ['IS.AIR.GOOD.MT.K1', 'Air freight', 'million tonne-km'],
    ['IS.RRS.GOOD.MT.K6', 'Rail freight', 'million tonne-km'],
    ['AG.YLD.CREL.KG', 'Cereal yield', 'kg per hectare'],
    ['AG.PRD.FOOD.XD', 'Food production index', 'index'],
    ['AG.LND.ARBL.HA', 'Arable land', 'hectares'],
    ['AG.LND.FRST.K2', 'Forest area', 'km²'],
    ['ER.H2O.INTR.K3', 'Renewable freshwater resources', 'billion m³'],
    ['NY.GDP.TOTL.RT.ZS', 'Natural resource rents', '% of GDP'],
    ['GB.XPD.RSDV.GD.ZS', 'Research and development', '% of GDP'],
    ['IP.PAT.RESD', 'Patent applications by residents', 'applications'],
  ]),
  {
    sourceId: 'elexon-bmrs',
    datasetId: 'gb-generation-by-fuel',
    coinDomain: 'MOONREY_COIN',
    title: 'Great Britain electricity generation by fuel, half-hourly',
    refreshMs: 30 * MINUTE,
    url: () => 'https://data.elexon.co.uk/bmrs/api/v1/generation/outturn/summary?includeNegativeGeneration=true&format=json',
    parse: parseElexonGeneration,
  },
  {
    sourceId: 'gb-carbon-intensity',
    datasetId: 'gb-carbon-intensity',
    coinDomain: 'MOONREY_COIN',
    title: 'Great Britain grid carbon intensity, half-hourly',
    refreshMs: 30 * MINUTE,
    // The last 24 hours, so a short outage leaves no gap.
    url: (nowMs) => `https://api.carbonintensity.org.uk/intensity/${new Date(nowMs).toISOString().slice(0, 16)}Z/pt24h`,
    parse: parseCarbonIntensity,
  },
  {
    sourceId: 'usgs-earthquakes',
    datasetId: 'earthquakes-m2.5',
    coinDomain: 'MOONREY_COIN',
    title: 'Earthquakes of magnitude 2.5 and above, last 30 days',
    refreshMs: 15 * MINUTE,
    url: (nowMs) =>
      `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&orderby=time&minmagnitude=2.5&limit=10000&starttime=${new Date(nowMs - 30 * DAY).toISOString().slice(0, 10)}`,
    parse: parseUsgsEarthquakes,
  },
  {
    sourceId: 'nasa-eonet',
    datasetId: 'open-natural-events',
    coinDomain: 'MOONREY_COIN',
    title: 'Open natural events: wildfires, storms, volcanoes, ice',
    refreshMs: HOUR,
    url: () => 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=1000',
    parse: parseEonetEvents,
  },
];

const GOVERNANCE_DIMENSIONS = [
  ['VA', 'Voice and accountability'],
  ['PV', 'Political stability and absence of violence'],
  ['GE', 'Government effectiveness'],
  ['RQ', 'Regulatory quality'],
  ['RL', 'Rule of law'],
  ['CC', 'Control of corruption'],
] as const;

/** SkyRey Coin: public records about institutions, never about individuals. */
const CIVIC: readonly Dataset[] = [
  ...worldBank(
    'SKYREY_COIN',
    'world-bank-wgi',
    GOVERNANCE_DIMENSIONS.flatMap(([code, title]) => [
      [`GOV_WGI_${code}.EST`, `${title}, estimate`, 'standard normal units'] as const,
      [`GOV_WGI_${code}.SE`, `${title}, standard error`, 'standard normal units'] as const,
    ]),
  ),
  ...worldBank('SKYREY_COIN', 'world-bank-wdi', [
    ['GC.XPN.TOTL.GD.ZS', 'Government expense', '% of GDP'],
    ['GC.TAX.TOTL.GD.ZS', 'Tax revenue', '% of GDP'],
    ['SE.XPD.TOTL.GD.ZS', 'Government spending on education', '% of GDP'],
    ['SH.XPD.GHED.GD.ZS', 'Government spending on health', '% of GDP'],
    ['MS.MIL.XPND.GD.ZS', 'Military expenditure', '% of GDP'],
    ['SG.GEN.PARL.ZS', 'Seats held by women in national parliaments', '% of seats'],
    ['IQ.SPI.OVRL', 'Statistical performance indicators', 'score 0-100'],
  ]),
  {
    sourceId: 'us-treasury-fiscaldata',
    datasetId: 'us-debt-to-the-penny',
    coinDomain: 'SKYREY_COIN',
    title: 'U.S. public debt, daily since 1993',
    refreshMs: 6 * HOUR,
    url: () =>
      'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?sort=-record_date&page[size]=10000',
    parse: parseTreasuryDebt,
  },
  {
    sourceId: 'usaspending',
    datasetId: 'us-agency-budgets',
    coinDomain: 'SKYREY_COIN',
    title: 'U.S. federal agency budgets, obligations and outlays',
    refreshMs: DAY,
    url: () => 'https://api.usaspending.gov/api/v2/references/toptier_agencies/',
    parse: parseUsaSpendingAgencies,
  },
  {
    sourceId: 'federal-register',
    datasetId: 'us-federal-register',
    coinDomain: 'SKYREY_COIN',
    title: 'U.S. Federal Register documents',
    refreshMs: HOUR,
    url: () =>
      'https://www.federalregister.gov/api/v1/documents.json?per_page=1000&order=newest&fields[]=document_number&fields[]=title&fields[]=type&fields[]=publication_date&fields[]=agency_names&fields[]=html_url',
    parse: parseFederalRegister,
  },
  {
    sourceId: 'uk-contracts-finder',
    datasetId: 'uk-contract-awards',
    coinDomain: 'SKYREY_COIN',
    title: 'UK public contract awards',
    refreshMs: HOUR,
    url: () => 'https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search?stages=award&limit=100',
    parse: parseContractsFinder,
  },
];

export const DATASETS: readonly Dataset[] = Object.freeze([...HUMAN, ...PRODUCTIVE, ...CIVIC, ...PUBLISHER_DATASETS]);

export function sourceOf(dataset: Dataset): Source {
  const source = SOURCES.find((s) => s.id === dataset.sourceId);
  if (source === undefined) throw new Error(`dataset ${dataset.datasetId} has no source`);
  return source;
}
