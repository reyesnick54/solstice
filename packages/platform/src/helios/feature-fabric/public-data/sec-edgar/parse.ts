import { asUtcInstant, type UtcInstant } from '@solstice/domain';
import type { SecEdgarFactRecord, SecEdgarSubmissionRecord } from '@solstice/external-data';

import type { HeliosPublicEquityIssuer } from '../universe.ts';
import type { SecCompanyFactsPayload, SecSubmissionsPayload } from '../live/sec-edgar-transport.ts';

type CompanyFactUnitRow = {
  readonly end?: string;
  readonly val?: number;
  readonly fy?: number;
  readonly fp?: string;
  readonly form?: string;
  readonly filed?: string;
  readonly accn?: string;
};

function filedToKnowableAt(filed: string): UtcInstant {
  return asUtcInstant(`${filed}T22:00:00.000Z`);
}

function filingIdFrom(accession: string, form: string, periodEnd: string): string {
  const slug = accession.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20);
  return `edgar:${slug}:${form}:${periodEnd}`;
}

export function parseCompanyFactsToSubmissions(input: {
  readonly issuer: HeliosPublicEquityIssuer;
  readonly payload: SecCompanyFactsPayload;
  readonly arrivalTime: UtcInstant;
}): readonly SecEdgarSubmissionRecord[] {
  const factsRoot = input.payload.facts as Record<string, Record<string, { units?: Record<string, CompanyFactUnitRow[]> }>> | undefined;
  if (!factsRoot) {
    return Object.freeze([]);
  }

  type FilingBucket = {
    form: string;
    filed: string;
    periodEnd: string;
    accessionNumber: string;
    facts: SecEdgarFactRecord[];
  };

  const byFiling = new Map<string, FilingBucket>();

  for (const taxonomy of Object.values(factsRoot)) {
    for (const [concept, conceptBody] of Object.entries(taxonomy)) {
      const units = conceptBody.units ?? {};
      for (const unitRows of Object.values(units)) {
        for (const row of unitRows) {
          if (!row.filed || !row.form || !row.end || row.val === undefined) continue;
          const accessionNumber = row.accn ?? `local-${row.filed}-${row.form}`;
          const key = `${accessionNumber}|${row.form}|${row.end}`;
          let bucket = byFiling.get(key);
          if (!bucket) {
            bucket = {
              form: row.form,
              filed: row.filed,
              periodEnd: row.end,
              accessionNumber,
              facts: [],
            };
            byFiling.set(key, bucket);
          }
          bucket.facts.push(
            Object.freeze({
              concept: `us-gaap:${concept}`,
              unit: 'USD',
              valueMinor: BigInt(Math.round(row.val * 100)),
              numericValue: row.val,
              periodEnd: row.end,
              periodStart: null,
            }),
          );
        }
      }
    }
  }

  const submissions: SecEdgarSubmissionRecord[] = [];
  for (const group of byFiling.values()) {
    const publishedAtUtc = filedToKnowableAt(group.filed);
    const filingId = filingIdFrom(group.accessionNumber, group.form, group.periodEnd);
    submissions.push(
      Object.freeze({
        filingId,
        accessionNumber: group.accessionNumber,
        form: group.form as SecEdgarSubmissionRecord['form'],
        filingDate: group.filed,
        acceptedAtUtc: publishedAtUtc,
        publishedAtUtc,
        fiscalPeriod: group.periodEnd.slice(0, 7),
        reportPeriod: group.periodEnd,
        canonicalEntityId: input.issuer.canonicalEntityId,
        companyName: input.issuer.legalName,
        documentUrl: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${input.issuer.cik}&type=${encodeURIComponent(group.form)}`,
        facts: Object.freeze(group.facts),
        segments: Object.freeze([]),
        guidance: Object.freeze([]),
        corporateActions: Object.freeze([]),
      }),
    );
  }

  return Object.freeze(submissions);
}

export function parseSubmissionsRecentFilings(input: {
  readonly issuer: HeliosPublicEquityIssuer;
  readonly payload: SecSubmissionsPayload;
}): readonly { readonly accessionNumber: string; readonly form: string; readonly filingDate: string }[] {
  const filings = input.payload.filings as
    | { readonly recent?: Record<string, readonly string[]> }
    | undefined;
  const recent = filings?.recent;
  if (!recent) return Object.freeze([]);

  const forms = recent.form ?? [];
  const dates = recent.filingDate ?? [];
  const accessions = recent.accessionNumber ?? [];
  const len = Math.min(forms.length, dates.length, accessions.length);
  const out: { accessionNumber: string; form: string; filingDate: string }[] = [];
  for (let i = 0; i < len; i += 1) {
    out.push(
      Object.freeze({
        accessionNumber: accessions[i]!,
        form: forms[i]!,
        filingDate: dates[i]!,
      }),
    );
  }
  return Object.freeze(out);
}