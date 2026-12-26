import { deepStrictEqual } from 'node:assert/strict';

import {
  MODEL_TESTIMONY_VAULT_ENABLED,
  MODEL_TESTIMONY_VAULT_PUBLICATION_ENABLED,
  MODEL_TESTIMONY_VAULT_SIMULATION_ONLY,
} from './models/vault-posture-off.ts';
import {
  TESTIMONY_VAULT_ENABLED,
  TESTIMONY_VAULT_PUBLICATION_ENABLED,
  TESTIMONY_VAULT_SIMULATION_ONLY,
} from '../testimony/flags.ts';

/** Keeps the formal posture twin aligned with Wave 10 testimony flags without importing testimony from models/. */
export function assertTestimonyPostureFlagsMatchImplementation(): void {
  deepStrictEqual(MODEL_TESTIMONY_VAULT_ENABLED, TESTIMONY_VAULT_ENABLED);
  deepStrictEqual(MODEL_TESTIMONY_VAULT_PUBLICATION_ENABLED, TESTIMONY_VAULT_PUBLICATION_ENABLED);
  deepStrictEqual(MODEL_TESTIMONY_VAULT_SIMULATION_ONLY, TESTIMONY_VAULT_SIMULATION_ONLY);
}