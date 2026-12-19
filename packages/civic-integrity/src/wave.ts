import type { CipDomainLayer } from './layers.ts';
import { CIP_DOMAIN_LAYERS } from './layers.ts';

export const CIP_WAVE = 0 as const;

export type CivicIntegrityPackageManifest = Readonly<{
  wave: typeof CIP_WAVE;
  layers: readonly CipDomainLayer[];
  legalReviewState: 'RESEARCH_REQUIRED';
}>;

export function civicIntegrityPackageManifest(): CivicIntegrityPackageManifest {
  return Object.freeze({
    wave: CIP_WAVE,
    layers: CIP_DOMAIN_LAYERS,
    legalReviewState: 'RESEARCH_REQUIRED',
  });
}