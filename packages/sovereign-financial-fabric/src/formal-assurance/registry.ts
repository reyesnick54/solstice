import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SFF3_FORMAL_CLAIM_LANGUAGE,
  SFF3_FORMAL_NOT_WHOLE_SYSTEM,
  type Sff3InvariantRegistry,
} from './types.ts';

export function sff3InvariantRegistryPath(): string {
  return join(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    'formal',
    'registry',
    'sff3-invariant-registry.json',
  );
}

export function loadSff3InvariantRegistry(): Sff3InvariantRegistry {
  const registry = JSON.parse(readFileSync(sff3InvariantRegistryPath(), 'utf8')) as Sff3InvariantRegistry;
  if (registry.schemaVersion !== 'sunrey.sff3.invariant-registry.v1') {
    throw new Error('Sff3InvariantRegistry schemaVersion must be sunrey.sff3.invariant-registry.v1');
  }
  if (registry.owner !== 'packages/sovereign-financial-fabric/src/formal-assurance') {
    throw new Error('Sff3InvariantRegistry owner must remain packages/sovereign-financial-fabric/src/formal-assurance');
  }
  if (registry.claimLanguage !== SFF3_FORMAL_CLAIM_LANGUAGE) {
    throw new Error('Sff3InvariantRegistry must use precise claim language');
  }
  if (registry.notWholeSystemVerification !== SFF3_FORMAL_NOT_WHOLE_SYSTEM) {
    throw new Error('Sff3InvariantRegistry must not claim whole-system verification');
  }
  if (registry.invariants.length < 10) {
    throw new Error('Sff3InvariantRegistry must define critical monetary invariants');
  }
  const ids = new Set<string>();
  for (const row of registry.invariants) {
    if (ids.has(row.invariantId)) {
      throw new Error(`duplicate invariant id ${row.invariantId}`);
    }
    ids.add(row.invariantId);
  }
  return registry;
}