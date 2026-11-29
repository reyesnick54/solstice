/**
 * Enterprise / institutional tenant isolation helpers.
 */

export type TenantScope = {
  readonly tenantId: string;
  readonly tenantKind: 'consumer' | 'merchant' | 'institution' | 'developer';
};

export type TenantIsolationViolation = {
  readonly ok: false;
  readonly code: 'TENANT_SCOPE_MISMATCH';
  readonly message: string;
};

export type TenantIsolationOk = {
  readonly ok: true;
};

export function assertTenantScope(
  scope: TenantScope,
  resourceTenantId: string,
): TenantIsolationOk | TenantIsolationViolation {
  if (scope.tenantId !== resourceTenantId) {
    return Object.freeze({
      ok: false,
      code: 'TENANT_SCOPE_MISMATCH',
      message: `${scope.tenantKind} tenant ${scope.tenantId} cannot access resource for tenant ${resourceTenantId}`,
    });
  }
  return Object.freeze({ ok: true });
}

export function tenantIdFromHeaders(
  headers: Readonly<Record<string, string>>,
  kind: TenantScope['tenantKind'],
): string | null {
  const keys =
    kind === 'institution'
      ? ['x-atlas-institution-id', 'X-Atlas-Institution-Id']
      : kind === 'merchant'
        ? ['x-prism-merchant-id', 'X-Prism-Merchant-Id']
        : kind === 'developer'
          ? ['x-sunrey-developer-app-id', 'X-Sunrey-Developer-App-Id']
          : ['x-sunrey-tenant-id', 'X-Sunrey-Tenant-Id'];
  for (const key of keys) {
    const value = headers[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return null;
}