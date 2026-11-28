/**
 * ATLAS sandbox example — institution SDK against Platform API (simulation).
 */

import { sandboxTokenForInstitution } from '../../../packages/sunrey-chain/src/atlas/release-candidate/institution-auth.ts';
import { SIM_BANK_WEST_ID } from '../../../packages/sunrey-chain/src/atlas/simulator/fixtures.ts';
import { AtlasInstitutionalClient } from '../src/atlas-institutional/client.ts';

const baseUrl = process.env.SUNREY_PLATFORM_API_URL ?? 'http://127.0.0.1:8787';

async function main(): Promise<void> {
  const client = new AtlasInstitutionalClient({
    baseUrl,
    institutionId: SIM_BANK_WEST_ID,
    accessToken: sandboxTokenForInstitution(SIM_BANK_WEST_ID),
  });

  try {
    const capabilities = await client.discoverCapabilities();
    const balance = await client.getAccountBalance('acct-west-eur', 'EUR');
    const metrics = await client.getOperationalMetrics();
    console.log(JSON.stringify({ capabilities, balance, metrics }, null, 2));
  } catch (error) {
    console.warn(
      'Start the platform API sandbox and run treasury E2E qualification via tests/sff3-018-atlas-release-candidate.test.ts.',
      error,
    );
    process.exitCode = 1;
  }
}

await main();