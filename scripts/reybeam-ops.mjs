#!/usr/bin/env node
/**
 * ReyBeam operator CLI (simulation only).
 */
import { reybeamOpsUsage, runReyBeamOps } from '../packages/reybeam/src/ops/cli.ts';

const argv = process.argv.slice(2);
if (argv[0] === '--help' || argv[0] === '-h') {
  console.log(reybeamOpsUsage());
  process.exit(0);
}

try {
  const payload = runReyBeamOps(argv);
  if (payload instanceof Promise) {
    const resolved = await payload;
    console.log(JSON.stringify(resolved, null, 2));
  } else {
    console.log(JSON.stringify(payload, null, 2));
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}