import type { SkyreyFormalProfileName } from './types.ts';

export type SkyreyFormalProfile = {
  readonly name: SkyreyFormalProfileName;
  readonly propertySequenceCases: number;
};

export const FORMAL_SMOKE_PROFILE: SkyreyFormalProfile = Object.freeze({
  name: 'FORMAL_SMOKE',
  propertySequenceCases: 64,
});

export const FORMAL_EXTENDED_PROFILE: SkyreyFormalProfile = Object.freeze({
  name: 'FORMAL_EXTENDED',
  propertySequenceCases: 512,
});

export function resolveSkyreyFormalProfile(name?: string): SkyreyFormalProfile {
  if (name === 'FORMAL_EXTENDED' || process.env.FORMAL_PROFILE === 'FORMAL_EXTENDED') {
    return FORMAL_EXTENDED_PROFILE;
  }
  return FORMAL_SMOKE_PROFILE;
}