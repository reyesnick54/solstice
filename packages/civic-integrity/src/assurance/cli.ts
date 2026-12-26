#!/usr/bin/env node
/**
 * Civic fuzz runner for `npm run test:fuzz-smoke` / `test:fuzz-extended` (Wave 11 / P11.2).
 * Seeds come from FUZZ_SEED (default 1102); profiles are the SunRey Chain harness profiles.
 */
import { runCivicFuzzProfile } from './fuzz/civic-fuzz.ts';

function usage(): string {
  return ['civic-fuzz fuzz-smoke', 'civic-fuzz fuzz-extended'].join('\n');
}

async function main(argv: readonly string[]): Promise<void> {
  const command = argv[0];
  const seed = Number(process.env.FUZZ_SEED ?? '1102');
  if (command === 'fuzz-smoke' || command === 'fuzz-extended') {
    const report = await runCivicFuzzProfile(command === 'fuzz-smoke' ? 'FUZZ_SMOKE' : 'FUZZ_EXTENDED', seed);
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  throw new Error(usage());
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
