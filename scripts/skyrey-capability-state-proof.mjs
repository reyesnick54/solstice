#!/usr/bin/env node
import { createHash } from 'node:crypto';

import {
  assertCapabilityStateLocked,
  buildCapabilityStateProof,
} from '../packages/civic-integrity/src/assurance/capability-state-proof.ts';
import {
  TESTIMONY_VAULT_ENABLED,
  assertTestimonyVaultDisabledForWave10,
} from '../packages/civic-integrity/src/testimony/index.ts';

assertTestimonyVaultDisabledForWave10();
const proof = buildCapabilityStateProof({ testimonyVaultEnabled: TESTIMONY_VAULT_ENABLED });
assertCapabilityStateLocked(proof);
const evidenceDigest = createHash('sha256').update(proof.digest, 'utf8').digest('hex');
console.log(JSON.stringify({ proof, evidenceDigest }));