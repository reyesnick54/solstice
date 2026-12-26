#!/usr/bin/env node
import { runSkyreyDisasterRecoveryDrill } from '../packages/civic-integrity/src/assurance/disaster-recovery-drill.ts';

const result = runSkyreyDisasterRecoveryDrill();
console.log(JSON.stringify(result));
if (result.status !== 'PASS') {
  process.exit(1);
}