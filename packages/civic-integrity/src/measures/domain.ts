import { civicRecordDigest } from '../codec/hash.ts';
import { CIVIC_POLITICAL_TAXONOMY_TERM_DENYLIST } from '../graph/denylist.ts';

export const MEASURE_DOMAIN_TAXONOMY_SCHEMA = 'cip.measure.domain_taxonomy.v1' as const;

export type MeasureDomainDefinition = Readonly<{
  readonly domainId: string;
  readonly label: string;
  readonly description: string;
}>;

export type MeasureDomainTaxonomyV1 = Readonly<{
  readonly schemaVersion: typeof MEASURE_DOMAIN_TAXONOMY_SCHEMA;
  readonly taxonomyId: string;
  readonly domains: readonly MeasureDomainDefinition[];
  readonly taxonomyDigest: string;
}>;

export const FIXTURE_MEASURE_DOMAIN_TAXONOMY_DOMAINS: readonly MeasureDomainDefinition[] = Object.freeze([
  Object.freeze({ domainId: 'PUBLIC_FINANCE', label: 'Public finance', description: 'Budgets, spending, and fiscal reporting.' }),
  Object.freeze({ domainId: 'TRANSPARENCY', label: 'Transparency', description: 'Publication and access to institutional records.' }),
  Object.freeze({ domainId: 'STATISTICS', label: 'Statistics', description: 'Official statistical releases and methodology notes.' }),
]);

function containsPoliticalTaxonomyTerm(text: string): string | undefined {
  const normalized = text.toLowerCase().replace(/[^a-z0-9_-]+/gu, '');
  for (const term of CIVIC_POLITICAL_TAXONOMY_TERM_DENYLIST) {
    const t = term.replace(/[^a-z0-9_-]+/gu, '');
    if (normalized.includes(t)) {
      return term;
    }
  }
  return undefined;
}

export function validateMeasureDomainTaxonomyDomains(domains: readonly MeasureDomainDefinition[]): string | undefined {
  const seen = new Set<string>();
  for (const domain of domains) {
    if (domain.domainId.length === 0) {
      return 'empty domain id';
    }
    if (seen.has(domain.domainId)) {
      return `duplicate domain ${domain.domainId}`;
    }
    seen.add(domain.domainId);
    for (const field of [domain.domainId, domain.label, domain.description]) {
      const hit = containsPoliticalTaxonomyTerm(field);
      if (hit) {
        return `political taxonomy term ${hit} in ${domain.domainId}`;
      }
    }
  }
  return undefined;
}

export function measureDomainTaxonomyDigest(taxonomy: Omit<MeasureDomainTaxonomyV1, 'taxonomyDigest'>): string {
  return civicRecordDigest('sunrey/civic/measure/domain_taxonomy/v1', {
    schemaVersion: taxonomy.schemaVersion,
    taxonomyId: taxonomy.taxonomyId,
    domains: taxonomy.domains.map((d) => ({ ...d })),
  });
}

export function buildMeasureDomainTaxonomy(input: {
  readonly taxonomyId: string;
  readonly domains: readonly MeasureDomainDefinition[];
}): MeasureDomainTaxonomyV1 {
  const refusal = validateMeasureDomainTaxonomyDomains(input.domains);
  if (refusal) {
    throw new Error(`domain taxonomy refused: ${refusal}`);
  }
  const partial = Object.freeze({
    schemaVersion: MEASURE_DOMAIN_TAXONOMY_SCHEMA,
    taxonomyId: input.taxonomyId,
    domains: Object.freeze(input.domains.map((d) => Object.freeze({ ...d }))),
  });
  const taxonomyDigest = measureDomainTaxonomyDigest(partial);
  return Object.freeze({ ...partial, taxonomyDigest });
}

export function fixtureMeasureDomainTaxonomy(): MeasureDomainTaxonomyV1 {
  return buildMeasureDomainTaxonomy({
    taxonomyId: 'fixture.testnet.v1',
    domains: FIXTURE_MEASURE_DOMAIN_TAXONOMY_DOMAINS,
  });
}