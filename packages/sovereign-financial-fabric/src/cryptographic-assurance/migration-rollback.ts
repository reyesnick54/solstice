export type MigrationSafeguard = {
  readonly id: string;
  readonly invariant: string;
  readonly violationBlocksRelease: boolean;
};

export const MIGRATION_SAFEGUARDS: readonly MigrationSafeguard[] = Object.freeze([
  {
    id: 'native_supply_unchanged',
    invariant: 'Migration must not alter native monetary supply',
    violationBlocksRelease: true,
  },
  {
    id: 'ownership_preserved',
    invariant: 'Migration must not lose ownership records',
    violationBlocksRelease: true,
  },
  {
    id: 'customer_assets_valid',
    invariant: 'Migration must not invalidate legitimate customer assets',
    violationBlocksRelease: true,
  },
  {
    id: 'historical_keys_protected',
    invariant: 'Migration must not expose historical private keys',
    violationBlocksRelease: true,
  },
  {
    id: 'no_unauthorized_transfer',
    invariant: 'Migration must not introduce unauthorized asset transfer',
    violationBlocksRelease: true,
  },
  {
    id: 'no_silent_downgrade',
    invariant: 'Migration must not silently downgrade required security controls',
    violationBlocksRelease: true,
  },
]);

export type RollbackPlan = {
  readonly migrationId: string;
  readonly rollbackToProtocolVersion: string;
  readonly preservesOwnership: true;
  readonly exposesHistoricalKeys: false;
};

export function validateRollbackPlan(plan: RollbackPlan): boolean {
  return plan.preservesOwnership === true && plan.exposesHistoricalKeys === false;
}