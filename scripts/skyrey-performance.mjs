#!/usr/bin/env node
import { writeFileSync } from 'node:fs';

import { measureSkyreyCivicPerformance, stableAssuranceJson } from '../packages/civic-integrity/src/assurance/index.ts';

const jsonPath = process.argv[2];
const report = await measureSkyreyCivicPerformance({ includeRunMetadata: true });
const serialized = `${stableAssuranceJson(report)}\n`;
if (jsonPath) {
  writeFileSync(jsonPath, serialized);
}
process.stdout.write(serialized);
const failed = report.goNoGo.some((row) => !row.pass);
process.exit(failed ? 1 : 0);