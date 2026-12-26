#!/usr/bin/env node
import { writeFileSync } from 'node:fs';

import { runSkyreyDisasterRecoveryDrill, stableAssuranceJson } from '../packages/civic-integrity/src/assurance/index.ts';

const jsonPath = process.argv[2];
const report = await runSkyreyDisasterRecoveryDrill({ includeRunMetadata: true });
const serialized = `${stableAssuranceJson(report)}\n`;
if (jsonPath) {
  writeFileSync(jsonPath, serialized);
}
process.stdout.write(serialized);
process.exit(report.scenarios.every((row) => row.pass) ? 0 : 1);