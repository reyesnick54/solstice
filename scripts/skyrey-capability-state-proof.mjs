#!/usr/bin/env node
/** P11.10 capability state proof: every SkyRey switch is read from the code it guards. */
import {
  assertCapabilityStateLocked,
  buildCapabilityStateProof,
} from '../packages/civic-integrity/src/assurance/capability-state-proof.ts';
import { assertTestimonyVaultDisabledForWave10 } from '../packages/civic-integrity/src/testimony/index.ts';

assertTestimonyVaultDisabledForWave10();
const proof = buildCapabilityStateProof();
assertCapabilityStateLocked(proof);
console.log(JSON.stringify({ proof }));
