import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import type { CivicSourceAdmissionRecord, CivicSourceFamily } from './types.ts';

const FIXTURE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/wave4-synthetic');

export const WAVE4_PIPELINE_SEED = 'skyrey-wave4-evidence-fixture-seed-v1' as const;

export const WAVE4_FOUR_VALIDATOR_FETCHERS = Object.freeze([
  'val_a',
  'val_b',
  'val_c',
  'val_d',
] as const);

export type Wave4FixtureDocumentKey =
  | 'alpina.gazette.en.v1'
  | 'alpina.gazette.en.v2'
  | 'alpina.gazette.fr.v1'
  | 'borealis.budget.en.v1'
  | 'borealis.execution.en.v1'
  | 'borealis.procurement.deleted'
  | 'coralense.stats.en.v1'
  | 'coralense.stats.es.v1'
  | 'coralense.procurement.quarantine';

export type Wave4SyntheticDocument = Readonly<{
  key: Wave4FixtureDocumentKey;
  filename: string;
  sourceId: string;
  jurisdictionId: string;
  family: CivicSourceFamily;
  subjectKind: 'JURISDICTION' | 'PUBLIC_AUTHORITY' | 'INSTITUTION';
  subjectId: string;
  language: 'en' | 'fr' | 'es';
  validTime: UtcInstant;
  knowableAt: UtcInstant;
  recordedAtSchedule: readonly UtcInstant[];
  translationOf?: Wave4FixtureDocumentKey;
  revisionOf?: Wave4FixtureDocumentKey;
  deleted?: boolean;
  quarantineExpected?: boolean;
}>;

export const WAVE4_SYNTHETIC_DOCUMENTS: readonly Wave4SyntheticDocument[] = Object.freeze([
  {
    key: 'alpina.gazette.en.v1',
    filename: 'alpina-gazette-en-v1.txt',
    sourceId: 'civic.src.synthetic.alpina.gazette.en',
    jurisdictionId: 'fict.juris.alpina',
    family: 'OFFICIAL_GAZETTE',
    subjectKind: 'PUBLIC_AUTHORITY',
    subjectId: 'fict.authority.alpina.gazette',
    language: 'en',
    validTime: asUtcInstant('2026-04-12T00:00:00.000Z'),
    knowableAt: asUtcInstant('2026-04-12T08:00:00.000Z'),
    recordedAtSchedule: [asUtcInstant('2026-04-12T09:00:00.000Z')],
  },
  {
    key: 'alpina.gazette.en.v2',
    filename: 'alpina-gazette-en-v2.txt',
    sourceId: 'civic.src.synthetic.alpina.gazette.en',
    jurisdictionId: 'fict.juris.alpina',
    family: 'OFFICIAL_GAZETTE',
    subjectKind: 'PUBLIC_AUTHORITY',
    subjectId: 'fict.authority.alpina.gazette',
    language: 'en',
    validTime: asUtcInstant('2026-04-12T00:00:00.000Z'),
    knowableAt: asUtcInstant('2026-04-13T08:00:00.000Z'),
    recordedAtSchedule: [asUtcInstant('2026-04-13T09:30:00.000Z')],
    revisionOf: 'alpina.gazette.en.v1',
  },
  {
    key: 'alpina.gazette.fr.v1',
    filename: 'alpina-gazette-fr-v1.txt',
    sourceId: 'civic.src.synthetic.alpina.gazette.fr',
    jurisdictionId: 'fict.juris.alpina',
    family: 'OFFICIAL_GAZETTE',
    subjectKind: 'PUBLIC_AUTHORITY',
    subjectId: 'fict.authority.alpina.gazette',
    language: 'fr',
    validTime: asUtcInstant('2026-04-12T00:00:00.000Z'),
    knowableAt: asUtcInstant('2026-04-12T10:00:00.000Z'),
    recordedAtSchedule: [asUtcInstant('2026-04-12T10:30:00.000Z')],
    translationOf: 'alpina.gazette.en.v1',
  },
  {
    key: 'borealis.budget.en.v1',
    filename: 'borealis-budget-en-v1.txt',
    sourceId: 'civic.src.synthetic.borealis.budget',
    jurisdictionId: 'fict.juris.borealis',
    family: 'BUDGET_PUBLICATION',
    subjectKind: 'INSTITUTION',
    subjectId: 'fict.authority.borealis.treasury',
    language: 'en',
    validTime: asUtcInstant('2026-03-01T00:00:00.000Z'),
    knowableAt: asUtcInstant('2026-03-01T12:00:00.000Z'),
    recordedAtSchedule: [asUtcInstant('2026-03-01T13:00:00.000Z')],
  },
  {
    key: 'borealis.execution.en.v1',
    filename: 'borealis-execution-en-v1.txt',
    sourceId: 'civic.src.synthetic.borealis.execution',
    jurisdictionId: 'fict.juris.borealis',
    family: 'EXECUTION_REPORT',
    subjectKind: 'INSTITUTION',
    subjectId: 'fict.authority.borealis.treasury',
    language: 'en',
    validTime: asUtcInstant('2026-03-31T00:00:00.000Z'),
    knowableAt: asUtcInstant('2026-04-15T12:00:00.000Z'),
    recordedAtSchedule: [asUtcInstant('2026-04-15T13:00:00.000Z')],
  },
  {
    key: 'borealis.procurement.deleted',
    filename: 'borealis-procurement-deleted.txt',
    sourceId: 'civic.src.synthetic.borealis.procurement',
    jurisdictionId: 'fict.juris.borealis',
    family: 'PROCUREMENT_NOTICE',
    subjectKind: 'PUBLIC_AUTHORITY',
    subjectId: 'fict.authority.borealis.procurement',
    language: 'en',
    validTime: asUtcInstant('2026-02-20T00:00:00.000Z'),
    knowableAt: asUtcInstant('2026-02-20T09:00:00.000Z'),
    recordedAtSchedule: [
      asUtcInstant('2026-02-20T09:30:00.000Z'),
      asUtcInstant('2026-03-05T10:00:00.000Z'),
    ],
    deleted: true,
  },
  {
    key: 'coralense.stats.en.v1',
    filename: 'coralense-stats-en-v1.txt',
    sourceId: 'civic.src.synthetic.coralense.stats.en',
    jurisdictionId: 'fict.juris.coralense',
    family: 'STATISTICAL_RELEASE',
    subjectKind: 'INSTITUTION',
    subjectId: 'fict.authority.coralense.statistics',
    language: 'en',
    validTime: asUtcInstant('2026-02-28T00:00:00.000Z'),
    knowableAt: asUtcInstant('2026-03-10T08:00:00.000Z'),
    recordedAtSchedule: [asUtcInstant('2026-03-10T09:00:00.000Z')],
  },
  {
    key: 'coralense.stats.es.v1',
    filename: 'coralense-stats-es-v1.txt',
    sourceId: 'civic.src.synthetic.coralense.stats.es',
    jurisdictionId: 'fict.juris.coralense',
    family: 'STATISTICAL_RELEASE',
    subjectKind: 'INSTITUTION',
    subjectId: 'fict.authority.coralense.statistics',
    language: 'es',
    validTime: asUtcInstant('2026-02-28T00:00:00.000Z'),
    knowableAt: asUtcInstant('2026-03-11T08:00:00.000Z'),
    recordedAtSchedule: [asUtcInstant('2026-03-11T09:00:00.000Z')],
    translationOf: 'coralense.stats.en.v1',
  },
  {
    key: 'coralense.procurement.quarantine',
    filename: 'coralense-procurement-quarantine.txt',
    sourceId: 'civic.src.synthetic.coralense.procurement',
    jurisdictionId: 'fict.juris.coralense',
    family: 'PROCUREMENT_NOTICE',
    subjectKind: 'PUBLIC_AUTHORITY',
    subjectId: 'fict.authority.coralense.procurement',
    language: 'en',
    validTime: asUtcInstant('2026-04-01T00:00:00.000Z'),
    knowableAt: asUtcInstant('2026-04-01T08:00:00.000Z'),
    recordedAtSchedule: [asUtcInstant('2026-04-01T08:30:00.000Z')],
    quarantineExpected: true,
  },
]);

/** Disputed absence: publication URL intermittently missing; corroboration does not reach four validators. */
export const WAVE4_DISPUTED_ABSENCE_SOURCE_ID = 'civic.src.synthetic.alpina.budget.absence' as const;

export function wave4SourceAdmissions(): readonly CivicSourceAdmissionRecord[] {
  const seen = new Map<string, CivicSourceAdmissionRecord>();
  for (const doc of WAVE4_SYNTHETIC_DOCUMENTS) {
    if (seen.has(doc.sourceId)) {
      continue;
    }
    seen.set(
      doc.sourceId,
      Object.freeze({
        sourceId: doc.sourceId,
        jurisdictionId: doc.jurisdictionId,
        family: doc.family,
        subjectKind: doc.subjectKind,
        subjectId: doc.subjectId,
        baseUrl: `https://synthetic.civic.invalid/${doc.jurisdictionId}/${doc.sourceId}`,
        admissionPolicyVersion: 'cip.admission.policy.wave4.synthetic.v1',
        admittedAtUtc: asUtcInstant('2026-01-01T00:00:00.000Z'),
        legalReviewState: 'RESEARCH_REQUIRED',
        synthetic: true,
      }),
    );
  }
  seen.set(WAVE4_DISPUTED_ABSENCE_SOURCE_ID, Object.freeze({
    sourceId: WAVE4_DISPUTED_ABSENCE_SOURCE_ID,
    jurisdictionId: 'fict.juris.alpina',
    family: 'BUDGET_PUBLICATION',
    subjectKind: 'INSTITUTION',
    subjectId: 'fict.authority.alpina.budget',
    baseUrl: `https://synthetic.civic.invalid/fict.juris.alpina/${WAVE4_DISPUTED_ABSENCE_SOURCE_ID}`,
    admissionPolicyVersion: 'cip.admission.policy.wave4.synthetic.v1',
    admittedAtUtc: asUtcInstant('2026-01-01T00:00:00.000Z'),
    legalReviewState: 'RESEARCH_REQUIRED',
    synthetic: true,
  }));
  return Object.freeze([...seen.values()].sort((a, b) => a.sourceId.localeCompare(b.sourceId)));
}

export function readWave4SyntheticBytes(filename: string): Buffer {
  return readFileSync(join(FIXTURE_ROOT, filename));
}

export function wave4DocumentByKey(key: Wave4FixtureDocumentKey): Wave4SyntheticDocument {
  const doc = WAVE4_SYNTHETIC_DOCUMENTS.find((entry) => entry.key === key);
  if (!doc) {
    throw new Error(`unknown wave4 fixture key ${key}`);
  }
  return doc;
}