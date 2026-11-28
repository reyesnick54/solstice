#!/usr/bin/env node
import { runAtlasE2eTreasuryDemonstration } from '../packages/treasury/src/atlas/release-candidate/e2e-scenario.ts';

const report = await runAtlasE2eTreasuryDemonstration();
console.log(
  JSON.stringify(
    report,
  (_, value) => (typeof value === 'bigint' ? value.toString() : value),
    2,
  ),
);
if (!report.ok) {
  process.exitCode = 1;
}