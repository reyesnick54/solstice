import { deepStrictEqual } from 'node:assert/strict';

import { ALLOWED_TRANSITIONS } from '../status/transitions.ts';
import { claimStatusMachineModel } from './models/claim-status.ts';

/** Ensures the formal claim-status twin stays aligned with the production transition table. */
export function assertClaimStatusModelMatchesImplementation(): void {
  for (const from of Object.keys(ALLOWED_TRANSITIONS) as Array<keyof typeof ALLOWED_TRANSITIONS>) {
    const expected = [...ALLOWED_TRANSITIONS[from]].sort();
    const actual = claimStatusMachineModel
      .next({ status: from, step: 0 })
      .map((row) => row.next!.status)
      .sort();
    deepStrictEqual(actual, expected, `transition table drift at ${from}`);
  }
}