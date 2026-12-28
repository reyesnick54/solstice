/**
 * One parser per publisher format. Publisher text is data: it is bounded,
 * stripped of control characters and never interpreted. A malformed record is
 * skipped; a malformed document throws so the source shows as failing.
 */

import { toExactDecimal } from './canonical.ts';
import type { ParsedRecord } from './types.ts';

type Json = Record<string, unknown>;

const MAX_TEXT = 400;

function object(value: unknown): Json | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : null;
}

function list(value: unknown, what: string): readonly unknown[] {
  if (!Array.isArray(value)) throw new Error(`unexpected response shape: ${what}`);
  return value;
}

export function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
  return text === '' ? null : text.slice(0, MAX_TEXT);
}

function utc(value: unknown): string | null {
  const text = typeof value === 'string' ? value : null;
  if (text === null) return null;
  const parsed = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00Z` : text);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

function httpsUrl(value: unknown, host: string, fallback: string): string {
  try {
    const url = new URL(String(value));
    if (url.protocol === 'https:' && url.hostname === host) return url.toString();
  } catch {
    // fall through
  }
  return fallback;
}

function collect(rows: readonly unknown[], map: (row: Json) => readonly ParsedRecord[]): readonly ParsedRecord[] {
  return rows.flatMap((row) => {
    const item = object(row);
    return item === null ? [] : map(item);
  });
}

export function parseWorldBank(body: unknown, indicator: string, unit: string): readonly ParsedRecord[] {
  const [, rows] = list(body, 'World Bank envelope');
  return collect(list(rows, 'World Bank rows'), (row) => {
    const value = toExactDecimal(row['value']);
    const name = cleanText(object(row['country'])?.['value']);
    const year = cleanText(row['date']);
    if (value === null || name === null || year === null || !/^\d{4}$/.test(year)) return [];
    const iso = cleanText(row['countryiso3code']);
    const subject = iso ?? `name:${name}`;
    return [
      {
        recordId: `${indicator}/${subject}/${year}`,
        subject: { id: subject, name },
        indicator,
        observedAt: `${year}-12-31T00:00:00.000Z`,
        value,
        unit,
        text: null,
        sourceUrl: `https://data.worldbank.org/indicator/${indicator}`,
      },
    ];
  });
}

export function parseUsgsEarthquakes(body: unknown): readonly ParsedRecord[] {
  return collect(list(object(body)?.['features'], 'USGS features'), (feature) => {
    const id = cleanText(feature['id']);
    const p = object(feature['properties']);
    const magnitude = toExactDecimal(p?.['mag']);
    const time = Number(p?.['time']);
    if (id === null || p === null || magnitude === null || !Number.isSafeInteger(time)) return [];
    const coordinates = object(feature['geometry'])?.['coordinates'];
    const [lon, lat, depth] = Array.isArray(coordinates) ? coordinates : [];
    return [
      {
        recordId: id,
        subject: { id: `geo:${String(lat)},${String(lon)}`, name: cleanText(p['place']) ?? 'Unnamed location' },
        indicator: 'earthquake.magnitude',
        observedAt: new Date(time).toISOString(),
        value: magnitude,
        unit: cleanText(p['magType']) ?? 'magnitude',
        text: `depth ${String(depth)} km; status ${cleanText(p['status']) ?? 'unknown'}`,
        sourceUrl: httpsUrl(p['url'], 'earthquake.usgs.gov', 'https://earthquake.usgs.gov/'),
      },
    ];
  });
}

export function parseEonetEvents(body: unknown): readonly ParsedRecord[] {
  return collect(list(object(body)?.['events'], 'EONET events'), (event) => {
    const id = cleanText(event['id']);
    const title = cleanText(event['title']);
    const geometry = Array.isArray(event['geometry']) ? event['geometry'] : [];
    const latest = object(geometry.at(-1));
    const observedAt = utc(latest?.['date']);
    if (id === null || title === null || latest === null || observedAt === null) return [];
    const category = object(Array.isArray(event['categories']) ? event['categories'][0] : null);
    const point = latest['type'] === 'Point' && Array.isArray(latest['coordinates']) ? latest['coordinates'] : null;
    return [
      {
        recordId: id,
        subject: { id: point ? `geo:${String(point[1])},${String(point[0])}` : id, name: title },
        indicator: `natural_event.${cleanText(category?.['id']) ?? 'uncategorized'}`,
        observedAt,
        value: toExactDecimal(latest['magnitudeValue']),
        unit: cleanText(latest['magnitudeUnit']),
        text: event['closed'] === null ? 'open' : 'closed',
        sourceUrl: httpsUrl(event['link'], 'eonet.gsfc.nasa.gov', 'https://eonet.gsfc.nasa.gov/'),
      },
    ];
  });
}

export function parseCarbonIntensity(body: unknown): readonly ParsedRecord[] {
  return collect(list(object(body)?.['data'], 'carbon intensity data'), (row) => {
    const from = utc(row['from']);
    const actual = toExactDecimal(object(row['intensity'])?.['actual']);
    if (from === null || actual === null) return [];
    return [
      {
        recordId: from,
        subject: { id: 'GBR', name: 'Great Britain' },
        indicator: 'electricity.carbon_intensity',
        observedAt: from,
        value: actual,
        unit: 'gCO2/kWh',
        text: null,
        sourceUrl: 'https://carbonintensity.org.uk/',
      },
    ];
  });
}

export function parseElexonGeneration(body: unknown): readonly ParsedRecord[] {
  return collect(list(body, 'Elexon periods'), (period) => {
    const start = utc(period['startTime']);
    if (start === null) return [];
    return collect(list(period['data'], 'Elexon fuels'), (row) => {
      const fuel = cleanText(row['fuelType']);
      const value = toExactDecimal(row['generation']);
      if (fuel === null || value === null) return [];
      return [
        {
          recordId: `${start}/${fuel}`,
          subject: { id: 'GBR', name: 'Great Britain' },
          indicator: `electricity.generation.${fuel.toLowerCase()}`,
          observedAt: start,
          value,
          unit: 'MW',
          text: null,
          sourceUrl: 'https://bmrs.elexon.co.uk/generation-by-fuel-type',
        },
      ];
    });
  });
}

export function parseTreasuryDebt(body: unknown): readonly ParsedRecord[] {
  const measures = [
    ['tot_pub_debt_out_amt', 'public_finance.debt.total'],
    ['debt_held_public_amt', 'public_finance.debt.held_by_public'],
    ['intragov_hold_amt', 'public_finance.debt.intragovernmental'],
  ] as const;
  return collect(list(object(body)?.['data'], 'Treasury data'), (row) => {
    const observedAt = utc(row['record_date']);
    if (observedAt === null) return [];
    return measures.flatMap(([field, indicator]) => {
      const value = toExactDecimal(row[field]);
      return value === null
        ? []
        : [
            {
              recordId: `${String(row['record_date'])}/${field}`,
              subject: { id: 'USA', name: 'United States' },
              indicator,
              observedAt,
              value,
              unit: 'USD',
              text: null,
              sourceUrl: 'https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/',
            },
          ];
    });
  });
}

export function parseUsaSpendingAgencies(body: unknown): readonly ParsedRecord[] {
  const measures = [
    ['budget_authority_amount', 'public_finance.budget_authority'],
    ['obligated_amount', 'public_finance.obligations'],
    ['outlay_amount', 'public_finance.outlays'],
  ] as const;
  return collect(list(object(body)?.['results'], 'USAspending results'), (row) => {
    const code = cleanText(row['toptier_code']);
    const name = cleanText(row['agency_name']);
    const year = cleanText(row['active_fy']);
    const quarter = cleanText(row['active_fq']);
    if (code === null || name === null || !/^\d{4}$/.test(year ?? '') || !/^[1-4]$/.test(quarter ?? '')) return [];
    // US fiscal quarter q of year y ends in calendar month 3q-3 (Q1 ends in December of y-1).
    const month = Number(quarter) * 3 - 3;
    const end = month === 0 ? Date.UTC(Number(year) - 1, 12, 0) : Date.UTC(Number(year), month, 0);
    return measures.flatMap(([field, indicator]) => {
      const value = toExactDecimal(row[field]);
      return value === null
        ? []
        : [
            {
              recordId: `${code}/FY${year}Q${quarter}/${field}`,
              subject: { id: `usa-agency:${code}`, name },
              indicator,
              observedAt: new Date(end).toISOString(),
              value,
              unit: 'USD',
              text: `fiscal year ${year} through quarter ${quarter}`,
              sourceUrl: 'https://www.usaspending.gov/agency',
            },
          ];
    });
  });
}

export function parseFederalRegister(body: unknown): readonly ParsedRecord[] {
  return collect(list(object(body)?.['results'], 'Federal Register results'), (row) => {
    const id = cleanText(row['document_number']);
    const title = cleanText(row['title']);
    const observedAt = utc(row['publication_date']);
    if (id === null || title === null || observedAt === null) return [];
    const agencies = Array.isArray(row['agency_names']) ? row['agency_names'].map(cleanText).filter((a) => a !== null) : [];
    const kind = (cleanText(row['type']) ?? 'document').toLowerCase().replace(/[^a-z]+/g, '_');
    return [
      {
        recordId: id,
        subject: { id: 'USA', name: agencies.slice(0, 3).join('; ').slice(0, MAX_TEXT) || 'United States government' },
        indicator: `public_record.${kind}`,
        observedAt,
        value: null,
        unit: null,
        text: title,
        sourceUrl: httpsUrl(row['html_url'], 'www.federalregister.gov', 'https://www.federalregister.gov/'),
      },
    ];
  });
}

/**
 * Buyers and values only. Supplier names, contacts and addresses are dropped
 * here, before anything is stored: a supplier can be a private individual.
 */
export function parseContractsFinder(body: unknown): readonly ParsedRecord[] {
  return collect(list(object(body)?.['releases'], 'Contracts Finder releases'), (release) => {
    const ocid = cleanText(release['ocid']);
    const observedAt = utc(release['date']);
    const buyer = object(release['buyer']);
    const buyerName = cleanText(buyer?.['name']);
    if (ocid === null || observedAt === null || buyerName === null) return [];
    const classification = object(object(release['tender'])?.['classification']);
    const awards = Array.isArray(release['awards']) ? release['awards'] : [];
    return collect(awards, (award) => {
      const amount = object(award['value']);
      const value = toExactDecimal(amount?.['amount']);
      const id = cleanText(award['id']);
      if (id === null) return [];
      return [
        {
          recordId: id,
          subject: { id: `gbr-buyer:${cleanText(buyer?.['id']) ?? 'unknown'}`, name: buyerName },
          indicator: 'procurement.award_value',
          observedAt,
          value,
          unit: value === null ? null : cleanText(amount?.['currency']),
          text: cleanText(classification?.['description']),
          sourceUrl: 'https://www.contractsfinder.service.gov.uk/',
        },
      ];
    });
  });
}
