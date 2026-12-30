/**
 * Connectors shared by many publishers: one per response format, configured by
 * data. Adding a publisher that speaks a known format needs no new code.
 *
 * Input is the output of `parseExactJson`, so every number is still the text
 * the publisher sent.
 */

import { toExactDecimal } from './canonical.ts';
import { cleanText } from './parsers.ts';
import type { ParsedRecord } from './types.ts';

type Json = Record<string, unknown>;

const DAY = 86_400_000;

/** Walks "a.b.0.c". `*` spreads an array, and `@` turns an object into {key, value} rows. */
export function select(body: unknown, path: string): readonly unknown[] {
  let current: readonly unknown[] = [body];
  for (const step of path === '' ? [] : path.split('.')) {
    current = current.flatMap((node): readonly unknown[] => {
      if (node === null || typeof node !== 'object') return [];
      if (step === '*') return Array.isArray(node) ? node : [];
      if (step === '@') return Object.entries(node as Json).map(([key, value]) => ({ key, value }));
      const next = (node as Json)[step];
      return next === undefined || next === null ? [] : [next];
    });
  }
  return current;
}

const first = (row: unknown, path: string): unknown => select(row, path)[0];

export type TimeFormat =
  | 'iso' // offset or Z included
  | 'utc' // "2026-12-29 05:54" or "...T05:00:00", documented by the publisher as UTC
  | 'date' // YYYY-MM-DD, with anything after it ignored
  | 'dmy' // 29.12.2026 or 29/12/2026
  | 'ymd' // 20261215
  | 'ymdh' // 2026110100
  | 'year' // 2024, 2024.0, 2024CY00 or 2024JJ00: end of that year
  | 'year-start' // the same, for figures counted on 1 January
  | 'month' // 2026-11 or 2026M11: end of that month
  | 'epoch-ms';

function utcDate(year: number, month: number, day: number): string | null {
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString() : null;
}

export function parseTime(raw: unknown, format: TimeFormat): string | null {
  const text = cleanText(raw);
  if (text === null) return null;
  const parsed = (value: string): string | null => {
    const time = Date.parse(value);
    return Number.isNaN(time) ? null : new Date(time).toISOString();
  };
  switch (format) {
    case 'iso':
      return /(?:Z|[+-]\d{2}:?\d{2})$/.test(text) ? parsed(text) : null;
    case 'utc':
      return /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(text) ? parsed(`${text.replace(' ', 'T').replace(/Z$/, '')}Z`) : null;
    case 'date': {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
      return m ? utcDate(Number(m[1]), Number(m[2]), Number(m[3])) : null;
    }
    case 'dmy': {
      const m = /^(\d{2})[./](\d{2})[./](\d{4})$/.exec(text);
      return m ? utcDate(Number(m[3]), Number(m[2]), Number(m[1])) : null;
    }
    case 'ymd':
    case 'ymdh': {
      const m = /^(\d{4})(\d{2})(\d{2})(\d{2})?$/.exec(text);
      return m ? utcDate(Number(m[1]), Number(m[2]), Number(m[3])) : null;
    }
    case 'year':
    case 'year-start': {
      const m = /^(\d{4})(?:\.0+|CY00|JJ00)?$/.exec(text);
      if (!m) return null;
      return format === 'year' ? utcDate(Number(m[1]), 12, 31) : utcDate(Number(m[1]), 1, 1);
    }
    case 'month': {
      const m = /^(\d{4})[-M](\d{2})$/.exec(text);
      return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).toISOString() : null;
    }
    case 'epoch-ms':
      return /^\d{12,13}$/.test(text) ? new Date(Number(text)).toISOString() : null;
  }
}

export type Measure = { readonly field: string; readonly indicator: string; readonly unit: string | null };

export type RowsSpec = {
  /** Path to the rows; see `select`. */
  readonly rows: string;
  /** Path to the time, or "year+month" paths that together give a `month`. */
  readonly time: string;
  readonly timeFormat: TimeFormat;
  readonly measures: readonly Measure[];
  /** A fixed subject, or fields that name it. */
  readonly subject: { readonly id: string; readonly name: string } | { readonly idField: string; readonly nameField: string; readonly prefix: string };
  readonly sourceUrl: string;
  /** Extra fields that make a record unique, beyond subject and time. */
  readonly key?: readonly string[];
  /** Keep only rows where these fields hold exactly these values. */
  readonly where?: Readonly<Record<string, string>>;
  /** What the publisher writes when there is no value. */
  readonly missing?: string;
};

function timeOf(row: unknown, path: string): unknown {
  const [year, month] = path.split('+');
  if (month === undefined) return first(row, path);
  return `${String(first(row, year!))}M${String(first(row, month)).replace(/^M/, '').padStart(2, '0')}`;
}

/** Rows of JSON, which covers most public APIs. */
export function parseRows(body: unknown, spec: RowsSpec): readonly ParsedRecord[] {
  const rows = select(body, spec.rows);
  return rows.flatMap((row) => {
    if (Object.entries(spec.where ?? {}).some(([field, value]) => first(row, field) !== value)) return [];
    const observedAt = parseTime(timeOf(row, spec.time), spec.timeFormat);
    if (observedAt === null) return [];
    let subject: { id: string; name: string };
    if ('id' in spec.subject) subject = spec.subject;
    else {
      const id = cleanText(first(row, spec.subject.idField));
      if (id === null) return [];
      subject = { id: `${spec.subject.prefix}${id}`, name: cleanText(first(row, spec.subject.nameField)) ?? id };
    }
    const extra = (spec.key ?? []).map((field) => cleanText(first(row, field)) ?? '-');
    return spec.measures.flatMap((measure) => {
      const raw = first(row, measure.field);
      const value = raw === spec.missing ? null : toExactDecimal(raw);
      if (value === null) return [];
      return [
        {
          recordId: [measure.indicator, subject.id, ...extra, observedAt].join('/'),
          subject,
          indicator: measure.indicator,
          observedAt,
          value,
          unit: measure.unit,
          text: extra.length > 0 ? extra.join('; ') : null,
          sourceUrl: spec.sourceUrl,
        },
      ];
    });
  });
}

/** A running total the publisher reports without a date. It is dated the day we read it. */
export function parseCount(
  body: unknown,
  nowMs: number,
  spec: { readonly path: string; readonly indicator: string; readonly unit: string; readonly subject: { readonly id: string; readonly name: string }; readonly sourceUrl: string },
): readonly ParsedRecord[] {
  const value = toExactDecimal(first(body, spec.path));
  if (value === null) return [];
  const observedAt = new Date(Math.floor(nowMs / DAY) * DAY).toISOString();
  return [
    {
      recordId: `${spec.indicator}/${spec.subject.id}/${observedAt}`,
      subject: spec.subject,
      indicator: spec.indicator,
      observedAt,
      value,
      unit: spec.unit,
      text: 'total on the day it was read',
      sourceUrl: spec.sourceUrl,
    },
  ];
}

/** JSON-stat 2.0, used by Eurostat and national statistics offices. */
export function parseJsonStat(
  body: unknown,
  spec: { readonly time: string; readonly timeFormat: TimeFormat; readonly geo: string; readonly geoPrefix: string; readonly indicator: string; readonly unit: string; readonly sourceUrl: string },
): readonly ParsedRecord[] {
  const ids = select(body, 'id.*').map(String);
  const sizes = select(body, 'size.*').map(Number);
  if (ids.length === 0 || ids.length !== sizes.length || !ids.includes(spec.time) || !ids.includes(spec.geo)) {
    throw new Error('unexpected response shape: JSON-stat dimensions');
  }
  const codes = ids.map((id) => {
    const index = first(body, `dimension.${id}.category.index`);
    if (Array.isArray(index)) return index.map(String);
    return Object.entries((index ?? {}) as Json)
      .sort(([, a], [, b]) => Number(a) - Number(b))
      .map(([code]) => code);
  });
  const total = sizes.reduce((n, size) => n * size, 1);
  return select(body, 'value.@').flatMap((entry) => {
    const { key, value: raw } = entry as { key: string; value: unknown };
    const value = toExactDecimal(raw);
    let position = Number(key);
    if (value === null || !Number.isSafeInteger(position) || position < 0 || position >= total) return [];
    const at = new Map<string, string>();
    for (let d = ids.length - 1; d >= 0; d -= 1) {
      at.set(ids[d]!, codes[d]![position % sizes[d]!] ?? '');
      position = Math.floor(position / sizes[d]!);
    }
    const observedAt = parseTime(at.get(spec.time), spec.timeFormat);
    const geo = at.get(spec.geo);
    if (observedAt === null || !geo) return [];
    // Any other dimension that varies must be part of the identity.
    const extra = ids.filter((id, d) => id !== spec.time && id !== spec.geo && sizes[d]! > 1).map((id) => `${id}=${at.get(id)}`);
    return [
      {
        recordId: [spec.indicator, geo, ...extra, observedAt].join('/'),
        subject: { id: `${spec.geoPrefix}${geo}`, name: cleanText(first(body, `dimension.${spec.geo}.category.label.${geo}`)) ?? geo },
        indicator: spec.indicator,
        observedAt,
        value,
        unit: spec.unit,
        text: extra.length > 0 ? extra.join('; ') : null,
        sourceUrl: spec.sourceUrl,
      },
    ];
  });
}

/** SDMX-JSON 1.0 with one time dimension, used by central banks. */
export function parseSdmxSeries(
  body: unknown,
  spec: { readonly indicator: string; readonly unit: string; readonly subject: { readonly id: string; readonly name: string }; readonly sourceUrl: string },
): readonly ParsedRecord[] {
  const periods = select(body, 'data.structure.dimensions.observation.0.values.*').map((v) => parseTime(first(v, 'id'), 'date'));
  const series = select(body, 'data.dataSets.0.series.@');
  if (series.length !== 1) throw new Error('unexpected response shape: expected one SDMX series');
  return select(series[0], 'value.observations.@').flatMap((entry) => {
    const { key, value: cell } = entry as { key: string; value: unknown };
    const observedAt = periods[Number(key)] ?? null;
    const value = toExactDecimal(first(cell, '0'));
    if (observedAt === null || value === null) return [];
    return [{ recordId: `${spec.indicator}/${observedAt}`, subject: spec.subject, indicator: spec.indicator, observedAt, value, unit: spec.unit, text: null, sourceUrl: spec.sourceUrl }];
  });
}

/** The FDSN event text format shared by seismological services. The input is plain text. */
export function parseFdsnText(body: unknown, sourceUrl: string): readonly ParsedRecord[] {
  const lines = String(body).split(/\r?\n/);
  if (!lines[0]?.startsWith('#EventID')) throw new Error('unexpected response shape: FDSN header');
  return lines.slice(1).flatMap((line) => {
    const f = line.split('|');
    const id = cleanText(f[0]);
    const observedAt = parseTime(f[1], 'utc');
    const value = toExactDecimal(f[10]);
    // Agencies also list quarry blasts and controlled explosions.
    const type = cleanText(f[13]);
    if (type !== null && type !== 'earthquake' && type !== 'induced or triggered event') return [];
    if (id === null || observedAt === null || value === null) return [];
    return [
      {
        recordId: id,
        subject: { id: `geo:${cleanText(f[2]) ?? '?'},${cleanText(f[3]) ?? '?'}`, name: cleanText(f[12]) ?? 'Unnamed location' },
        indicator: 'earthquake.magnitude',
        observedAt,
        value,
        unit: cleanText(f[9]) ?? 'magnitude',
        text: `depth ${cleanText(f[4]) ?? 'unknown'} km`,
        sourceUrl,
      },
    ];
  });
}
