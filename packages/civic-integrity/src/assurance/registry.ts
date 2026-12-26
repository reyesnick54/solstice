import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SKYREY_FORMAL_CLAIM_LANGUAGE,
  SKYREY_FORMAL_NOT_WHOLE_SYSTEM,
  type SkyreyFormalModelRegistry,
  type SkyreyInvariantRegistry,
} from './types.ts';

const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

export function skyreyInvariantRegistryPath(): string {
  return join(PKG_ROOT, 'formal/registry/skyrey-invariant-registry.json');
}

export function skyreyFormalModelRegistryPath(): string {
  return join(PKG_ROOT, 'formal/registry/skyrey-formal-registry.json');
}

export function loadSkyreyInvariantRegistry(): SkyreyInvariantRegistry {
  const registry = JSON.parse(readFileSync(skyreyInvariantRegistryPath(), 'utf8')) as SkyreyInvariantRegistry;
  if (registry.schemaVersion !== 'sunrey.skyrey.invariant-registry.v1') {
    throw new Error('SkyreyInvariantRegistry schemaVersion must be sunrey.skyrey.invariant-registry.v1');
  }
  if (registry.owner !== 'packages/civic-integrity/src/assurance') {
    throw new Error('SkyreyInvariantRegistry owner mismatch');
  }
  if (registry.claimLanguage !== SKYREY_FORMAL_CLAIM_LANGUAGE) {
    throw new Error('SkyreyInvariantRegistry must use precise claim language');
  }
  if (registry.notWholeSystemVerification !== SKYREY_FORMAL_NOT_WHOLE_SYSTEM) {
    throw new Error('SkyreyInvariantRegistry must not claim whole-system verification');
  }
  if (registry.invariants.length < 7) {
    throw new Error('SkyreyInvariantRegistry must map CIP invariants I1–I7');
  }
  return registry;
}

export function loadSkyreyFormalModelRegistry(): SkyreyFormalModelRegistry {
  const registry = JSON.parse(readFileSync(skyreyFormalModelRegistryPath(), 'utf8')) as SkyreyFormalModelRegistry;
  if (registry.schemaVersion !== 1) {
    throw new Error('SkyreyFormalModelRegistry schemaVersion must be 1');
  }
  if (registry.claimLanguage !== SKYREY_FORMAL_CLAIM_LANGUAGE) {
    throw new Error('SkyreyFormalModelRegistry claimLanguage mismatch');
  }
  if (registry.models.length < 5) {
    throw new Error('SkyreyFormalModelRegistry must list all CIP formal twins');
  }
  return registry;
}