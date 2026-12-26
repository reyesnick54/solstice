import { reportBodyDigest } from './canonical-report.ts';

export type SkyreyPerfProfile = 'PERF_SMOKE' | 'PERF_FULL';

export type SkyreyPerfQualifyResult = Readonly<{
  readonly schema: 'sunrey.skyrey.perf_qualify.v1';
  readonly profile: SkyreyPerfProfile;
  readonly benchCommands: readonly string[];
  readonly digest: string;
}>;

export function perfCommandsForProfile(profile: SkyreyPerfProfile): readonly string[] {
  if (profile === 'PERF_SMOKE') {
    return Object.freeze(['sunrey-bench sanity']);
  }
  return Object.freeze(['sunrey-bench sanity', 'sunrey-bench seven-validator', 'sunrey-bench micro']);
}

export function buildPerfQualifyPlan(profile: SkyreyPerfProfile): SkyreyPerfQualifyResult {
  const benchCommands = perfCommandsForProfile(profile);
  const body = {
    schema: 'sunrey.skyrey.perf_qualify.v1' as const,
    profile,
    benchCommands,
  };
  return Object.freeze({
    ...body,
    digest: reportBodyDigest(body),
  });
}