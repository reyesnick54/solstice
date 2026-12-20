/**
 * Offline SkyRey WISE emission walkthrough for testnet.v3 (test coins only).
 */

import { SKYREY_TESTNET_EMISSION_PARAMS_V3 } from '../native-assets/skyrey-emission-schedule.ts';
import {
  wiseEmissionTotal,
  wiseParameterSetForEpoch,
  wiseSplit,
  workMinorToWQ32,
} from '../native-assets/wise.ts';

const DEMO_EPOCHS = 3;

function fmt(n: bigint): string {
  return `${n.toString()} (test coin minor units)`;
}

export function runSkyReyEmissionDemo(): void {
  console.log('SkyRey emission demo — ENGINEERING SIMULATION / test coins only');
  const parameterSetVersion = SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion;
  console.log(`  parameter set: ${parameterSetVersion}`);
  console.log(
    `  phi=${SKYREY_TESTNET_EMISSION_PARAMS_V3.phiMinorPpm.toString()}ppm cap_e epoch-1=${wiseParameterSetForEpoch(parameterSetVersion, 1n).capEMinor.toString()}`,
  );
  console.log('');

  for (let epoch = 1; epoch <= DEMO_EPOCHS; epoch += 1) {
    const contributors = [
      { epochPseudonym: `demo.ep${epoch}.alpha`, deltaRMinor: 600_000n },
      { epochPseudonym: `demo.ep${epoch}.beta`, deltaRMinor: 400_000n },
    ];
    const wMinor = contributors.reduce((a, c) => a + c.deltaRMinor, 0n);
    const wQ32 = workMinorToWQ32(wMinor);
    const epochParams = wiseParameterSetForEpoch(parameterSetVersion, BigInt(epoch));
    const capE = epochParams.capEMinor;
    const eE = wiseEmissionTotal(wQ32, epochParams);
    const shares = wiseSplit(contributors, eE);
    console.log(`epoch ${epoch}`);
    console.log(`  W_e: ${fmt(wMinor)}`);
    console.log(`  Cap_e: ${fmt(capE)}`);
    console.log(`  E_e: ${fmt(eE)}`);
    console.log('  top shares:');
    for (const row of shares) {
      console.log(`    ${row.epochPseudonym} -> ${fmt(row.quantity)}`);
    }
    console.log('  holds: challenge window blocks (v3) before release');
    console.log('  releases / reversals / burns: see four-validator qualification tests');
    console.log('');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runSkyReyEmissionDemo();
}