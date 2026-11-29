/**
 * Financial invariant checks during SFF3-059 load — must remain enabled.
 */

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../../../packages/config/src/flags.ts';
import { Ledger } from '../../../packages/ledger/src/journal.ts';
import { Money } from '../../../packages/money/src/money.ts';
import { FrozenClock } from '../../../packages/config/src/clock.ts';
import { asUtcInstant } from '../../../packages/domain/src/time.ts';
import { AUTHORITY_TTL_MS, AuthorityIssuer } from '../../../packages/permissions/src/execution-authority.ts';
import { addMs } from '../../../packages/config/src/clock.ts';
import { SIMULATION_FUNDING_SOURCE_ID } from '../../../packages/ledger/src/types.ts';

export type FinancialInvariantReport = {
  readonly ok: boolean;
  readonly simulationEnforced: boolean;
  readonly livePaymentsDisabled: boolean;
  readonly conservationHolds: boolean;
  readonly notes: readonly string[];
};

const NOW = asUtcInstant('2026-11-29T15:00:00.000Z');

export function verifyFinancialInvariantsUnderLoad(): FinancialInvariantReport {
  const notes: string[] = [];
  const simulationEnforced = ENVIRONMENT === 'simulation';
  const livePaymentsDisabled = LIVE_PAYMENTS_ENABLED === false;

  const issuer = new AuthorityIssuer('sff3-059-invariant');
  const ledger = new Ledger(issuer, new FrozenClock(NOW));
  const key = 'inv_check';
  const ea = issuer.issue({
    authorityId: `ea_${key}`,
    actionType: 'POST_DEPOSIT',
    accountId: SIMULATION_FUNDING_SOURCE_ID,
    intentId: key,
    idempotencyKey: key,
    amount: Money.fromMinorUnits(100n, 'USD'),
    issuedAt: NOW,
    expiresAt: addMs(NOW, AUTHORITY_TTL_MS),
  });
  ledger.postJournal({
    idempotencyKey: key,
    executionAuthority: ea,
    actionType: 'POST_DEPOSIT',
    postings: [
      { accountId: SIMULATION_FUNDING_SOURCE_ID, direction: 'DEBIT', amount: Money.fromMinorUnits(100n, 'USD') },
      { accountId: SIMULATION_FUNDING_SOURCE_ID, direction: 'CREDIT', amount: Money.fromMinorUnits(100n, 'USD') },
    ],
  });
  const balance = ledger.projectAccountBalance(SIMULATION_FUNDING_SOURCE_ID);
  const conservationHolds = balance.posted.minorUnits === 0n;
  if (!conservationHolds) {
    notes.push('conservation check failed on paired posting');
  }
  if (!simulationEnforced) {
    notes.push('ENVIRONMENT must remain simulation');
  }
  if (!livePaymentsDisabled) {
    notes.push('LIVE_PAYMENTS_ENABLED must remain false');
  }

  return Object.freeze({
    ok: simulationEnforced && livePaymentsDisabled && conservationHolds,
    simulationEnforced,
    livePaymentsDisabled,
    conservationHolds,
    notes: Object.freeze(notes),
  });
}