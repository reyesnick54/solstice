import type { Iso20022MessageFamily } from './families.ts';

/** Supported schema identifiers for simulation conformance — not a universal bank matrix. */
export const ISO20022_SCHEMA_VERSIONS = [
  'pain.001.001.09',
  'pain.002.001.10',
  'pacs.008.001.08',
  'pacs.009.001.08',
  'pacs.002.001.10',
  'pacs.004.001.09',
  'camt.052.001.08',
  'camt.053.001.08',
  'camt.054.001.08',
] as const;

export type Iso20022SchemaVersion = (typeof ISO20022_SCHEMA_VERSIONS)[number];

export const SUPPORTED_VERSIONS_BY_FAMILY: Readonly<Record<Iso20022MessageFamily, readonly Iso20022SchemaVersion[]>> =
  Object.freeze({
    'pain.001': ['pain.001.001.09'],
    'pain.002': ['pain.002.001.10'],
    'pacs.008': ['pacs.008.001.08'],
    'pacs.009': ['pacs.009.001.08'],
    'pacs.002': ['pacs.002.001.10'],
    'pacs.004': ['pacs.004.001.09'],
    'camt.052': ['camt.052.001.08'],
    'camt.053': ['camt.053.001.08'],
    'camt.054': ['camt.054.001.08'],
  });

export function familyFromSchemaVersion(version: string): Iso20022MessageFamily | null {
  const prefix = version.split('.').slice(0, 2).join('.');
  if ((['pain.001', 'pain.002', 'pacs.008', 'pacs.009', 'pacs.002', 'pacs.004', 'camt.052', 'camt.053', 'camt.054'] as const).includes(prefix as Iso20022MessageFamily)) {
    return prefix as Iso20022MessageFamily;
  }
  return null;
}

export function isSupportedIso20022Version(family: Iso20022MessageFamily, version: string): version is Iso20022SchemaVersion {
  return (SUPPORTED_VERSIONS_BY_FAMILY[family] as readonly string[]).includes(version);
}