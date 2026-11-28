import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { InstitutionalTreasuryState, SettlementDeadline } from './types.ts';

function maxInstant(a: UtcInstant, b: UtcInstant): UtcInstant {
  return Date.parse(a) >= Date.parse(b) ? a : b;
}

export function buildInstitutionalTreasuryState(input: {
  readonly institutionId: string;
  readonly asOf: UtcInstant;
  readonly accounts: InstitutionalTreasuryState['accounts'];
  readonly incoming?: readonly SettlementDeadline[];
  readonly outgoing?: readonly SettlementDeadline[];
  readonly pending?: readonly SettlementDeadline[];
  readonly counterpartyExposure?: InstitutionalTreasuryState['counterpartyExposure'];
  readonly providerExposure?: InstitutionalTreasuryState['providerExposure'];
  readonly liquidityBuffersMinor?: Readonly<Record<string, bigint>>;
  readonly treasuryPolicies?: InstitutionalTreasuryState['treasuryPolicies'];
}): InstitutionalTreasuryState {
  const currencyMap = new Map<string, { available: bigint; reserved: bigint }>();
  for (const acct of input.accounts) {
    const row = currencyMap.get(acct.currency) ?? { available: 0n, reserved: 0n };
    currencyMap.set(acct.currency, {
      available: row.available + acct.verifiedAvailableMinor,
      reserved: row.reserved + acct.reservedMinor,
    });
  }
  let newestEvidence = input.asOf;
  for (const acct of input.accounts) {
    newestEvidence = maxInstant(newestEvidence, acct.evidenceObservedAt);
  }
  const evidenceFreshnessMs = BigInt(Math.max(0, Date.parse(input.asOf) - Date.parse(newestEvidence)));

  const currencyExposure = Object.freeze(
    [...currencyMap.entries()].map(([currency, row]) =>
      Object.freeze({
        currency,
        verifiedAvailableMinor: row.available,
        reservedMinor: row.reserved,
        netExposureMinor: row.available - row.reserved,
      }),
    ),
  );

  return Object.freeze({
    institutionId: input.institutionId,
    asOf: input.asOf,
    accounts: Object.freeze(input.accounts.map((row) => Object.freeze({ ...row }))),
    expectedIncoming: Object.freeze([...(input.incoming ?? [])].map((row) => Object.freeze({ ...row }))),
    expectedOutgoing: Object.freeze([...(input.outgoing ?? [])].map((row) => Object.freeze({ ...row }))),
    pendingObligations: Object.freeze([...(input.pending ?? [])].map((row) => Object.freeze({ ...row }))),
    counterpartyExposure: Object.freeze(
      [...(input.counterpartyExposure ?? [])].map((row) => Object.freeze({ ...row })),
    ),
    providerExposure: Object.freeze([...(input.providerExposure ?? [])].map((row) => Object.freeze({ ...row }))),
    currencyExposure,
    liquidityBuffersMinor: Object.freeze({ ...(input.liquidityBuffersMinor ?? {}) }),
    treasuryPolicies: Object.freeze([...(input.treasuryPolicies ?? [])].map((row) => Object.freeze({ ...row }))),
    evidenceFreshnessMs,
    simulationOnly: true,
    heliosMayNotMutateFinancialState: true,
  });
}

export function aggregateVerifiedByCurrency(state: InstitutionalTreasuryState): Readonly<Record<string, bigint>> {
  const out: Record<string, bigint> = {};
  for (const row of state.currencyExposure) {
    out[row.currency] = row.verifiedAvailableMinor;
  }
  return Object.freeze(out);
}