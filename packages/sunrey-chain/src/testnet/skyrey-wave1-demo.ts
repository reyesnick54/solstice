/**
 * Wave 1 SkyRey testnet protocol demo — runs canonical native-assets unit qualification.
 */

import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..');

function runNativeAssetsQualification(): string {
  const result = spawnSync(
    'cargo',
    ['test', '-p', 'sunrey-native-assets', 'skyrey_', '--', '--nocapture'],
    {
      cwd: join(ROOT, 'packages/sunrey-chain/rust'),
      encoding: 'utf8',
    },
  );
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || 'SkyRey Wave 1 qualification failed');
  }
  return result.stdout;
}

export function runSkyReyTestnetDemo(): {
  readonly label: string;
  readonly harnessOutput: string;
} {
  const harnessOutput = runNativeAssetsQualification();
  console.log('SkyRey Wave 1 testnet simulation (test coins only — not legal tender)');
  console.log('  network: SunRey Testnet 1 (offline native-assets qualification)');
  console.log('  asset: SKYREY_COIN (TEST_COIN)');
  console.log(
    '  qualification: EMIT_EPOCH issuance, replay/gap/cap rejects (see cargo test output)',
  );
  return { label: 'TEST_COIN', harnessOutput };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runSkyReyTestnetDemo();
}