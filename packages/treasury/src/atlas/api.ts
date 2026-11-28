import type { TenantId } from './ids.ts';
import type { PseudonymousAccountRef } from './ids.ts';
import { commitAccountState } from './commitment.ts';
import type { CryptographicLedgerTwinStore } from './clt-store.ts';
import { ATLAS_CLT_SCHEMA_VERSION } from './taxonomy.ts';

export type TenantAccessContext = {
  readonly authorizedTenantId: TenantId;
};

export function assertTenantAccess(ctx: TenantAccessContext, tenantId: TenantId): void {
  if (ctx.authorizedTenantId !== tenantId) {
    throw new Error('tenant isolation violation');
  }
}

export function readCurrentVerifiedState(
  store: CryptographicLedgerTwinStore,
  ctx: TenantAccessContext,
  tenantId: TenantId,
  ref?: PseudonymousAccountRef,
) {
  assertTenantAccess(ctx, tenantId);
  const states = store.listCurrentStates(tenantId);
  const filtered = ref ? states.filter((s) => s.pseudonymousAccountRef === ref) : states;
  return Object.freeze({
    schema: ATLAS_CLT_SCHEMA_VERSION,
    readOnly: true,
    authoritativeLedger: false,
    executableBalance: false,
    tenantId,
    accounts: filtered.map((s) =>
      Object.freeze({
        ...s,
        reportedLedgerBalanceMinor: s.reportedLedgerBalanceMinor.toString(),
        reportedAvailableBalanceMinor: s.reportedAvailableBalanceMinor.toString(),
        reservedBalanceMinor: s.reservedBalanceMinor?.toString() ?? null,
        restrictedBalanceMinor: s.restrictedBalanceMinor?.toString() ?? null,
        sourceEventSequence: s.sourceEventSequence?.toString() ?? null,
        stateCommitment: commitAccountState(s),
      }),
    ),
  });
}

export function readStateHistory(
  store: CryptographicLedgerTwinStore,
  ctx: TenantAccessContext,
  tenantId: TenantId,
  ref: PseudonymousAccountRef,
) {
  assertTenantAccess(ctx, tenantId);
  return Object.freeze({
    schema: ATLAS_CLT_SCHEMA_VERSION,
    readOnly: true,
    tenantId,
    pseudonymousAccountRef: ref,
    history: store.listStateHistory(tenantId, ref).map((s) => ({
      stateVersion: s.stateVersion,
      classification: s.classification,
      observationId: s.observationId,
      observationTimestamp: s.observationTimestamp,
      stateCommitment: commitAccountState(s),
    })),
  });
}

export function readAccountFreshness(
  store: CryptographicLedgerTwinStore,
  ctx: TenantAccessContext,
  tenantId: TenantId,
  ref: PseudonymousAccountRef,
) {
  assertTenantAccess(ctx, tenantId);
  const current = store.getCurrentState(tenantId, ref);
  if (!current) {
    return Object.freeze({ schema: ATLAS_CLT_SCHEMA_VERSION, found: false as const });
  }
  return Object.freeze({
    schema: ATLAS_CLT_SCHEMA_VERSION,
    found: true as const,
    classification: current.classification,
    sourceTimestamp: current.sourceTimestamp,
    observationTimestamp: current.observationTimestamp,
    stale: current.classification === 'STALE',
  });
}

export function readConflictingObservations(
  store: CryptographicLedgerTwinStore,
  ctx: TenantAccessContext,
  tenantId: TenantId,
) {
  assertTenantAccess(ctx, tenantId);
  return Object.freeze({
    schema: ATLAS_CLT_SCHEMA_VERSION,
    tenantId,
    anomalies: store.listAnomalies(tenantId).filter((a) => a.kind === 'CONFLICTING_OBSERVATION' || a.kind === 'DUPLICATE'),
  });
}

export function readEvidenceReferences(
  store: CryptographicLedgerTwinStore,
  ctx: TenantAccessContext,
  tenantId: TenantId,
) {
  assertTenantAccess(ctx, tenantId);
  return Object.freeze({
    schema: ATLAS_CLT_SCHEMA_VERSION,
    tenantId,
    observations: store.listObservationsForTenant(tenantId).map((o) => ({
      observationId: o.observationId,
      sourceEvidenceRef: o.sourceEvidenceRef,
      ingestedAt: o.ingestedAt,
    })),
  });
}